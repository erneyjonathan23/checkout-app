# Checkout de producto con pago con tarjeta

Tienda de una sola página donde la persona elige un producto, paga con tarjeta de crédito en un ambiente sandbox y recibe el resultado, con el stock actualizado.

| | |
|---|---|
| **App** | _pendiente: URL de CloudFront_ |
| **API** | _pendiente: URL del API_ |
| **Documentación del API (Swagger)** | `/docs` en el API (local: <http://localhost:3000/docs>) |

## Contenido

- [Flujo](#flujo)
- [Arquitectura](#arquitectura)
- [API](#api)
- [Modelo de datos](#modelo-de-datos)
- [Decisiones](#decisiones)
- [Seguridad](#seguridad)
- [Front](#front)
- [Cómo correrlo](#cómo-correrlo)
- [Pruebas y cobertura](#pruebas-y-cobertura)
- [Despliegue](#despliegue)

## Flujo

1. **Producto:** lista de productos con descripción, precio y unidades disponibles.
2. **Tarjeta y entrega:** un modal pide la tarjeta (detecta Visa y Mastercard) y los datos de envío.
3. **Resumen:** en un [backdrop](https://m2.material.io/components/backdrop), muestra el valor del producto, la tarifa base y el envío, y el botón de pagar.
4. **Resultado:** el estado final del pago.
5. **Producto:** vuelve a la tienda con el stock actualizado.

Si la persona recarga la página, la app sigue donde iba (sin guardar datos de la tarjeta).

## Arquitectura

```mermaid
flowchart LR
  subgraph Navegador
    SPA[React + Redux]
  end
  SPA -- "1. tarjeta (llave pública)" --> PP[(Pasarela de pagos)]
  PP -- "token" --> SPA
  SPA -- "2. token + datos" --> API[API Nest.js]
  API -- "3. cobro firmado (llave privada)" --> PP
  API --> DB[(DynamoDB)]
```

El número de la tarjeta va **directo del navegador a la pasarela**, que devuelve un token. El API solo recibe ese token, así que nunca ve ni guarda datos de tarjeta.

### Backend: hexagonal (puertos y adaptadores)

```
backend/src/
  shared/domain/result.ts            Result<T, E> para Railway Oriented Programming
  products/ transactions/ customers/ deliveries/
    domain/                          entidades, errores y puertos (clases abstractas)
    application/                     casos de uso: clases simples, sin Nest
    infrastructure/
      http/                          controladores: HTTP ⇄ caso de uso
      persistence/                   adaptadores en memoria y DynamoDB
      payment/                       adaptador HTTP de la pasarela
    *.module.ts                      conecta cada puerto con su adaptador
```

- El **dominio** define lo que necesita (`ProductRepository`, `PaymentGateway`…) sin saber cómo se implementa.
- Los **casos de uso** no importan Nest ni el SDK de AWS. Se prueban con adaptadores en memoria.
- Cambiar de base de datos es cambiar un adaptador: `DATABASE=memory` o `DATABASE=dynamodb`.

### Railway Oriented Programming

Cada paso devuelve un `Result`. Si uno falla, los siguientes no corren y el error sigue hasta el controlador, que lo traduce a HTTP en un solo lugar (`checkout-error.mapper.ts`).

```ts
// create-transaction.use-case.ts
const product = fromNullable(await products.findById(id), () => productNotFound(id));
const reserved = andThenAsync(product, (p) => this.reserveStock(p, quantity));
const pending = andThenAsync(reserved, (p) => this.register(p, input));
return andThenAsync(pending, (transaction) => this.charge(transaction, input));
```

## API

| Método | Ruta | Descripción |
|---|---|---|
| GET | `/products` | Productos con precio y stock |
| GET | `/products/:id` | Un producto (400 si el id no es UUID, 404 si no existe) |
| GET | `/fees` | Tarifa base y de envío |
| GET | `/acceptance-tokens` | Términos que la persona acepta antes de pagar (un solo uso) |
| POST | `/transactions` | Reserva el stock, crea la transacción en PENDING y cobra la tarjeta |
| GET | `/transactions/:id` | Estado de la transacción y de la entrega; mientras siga PENDING, consulta a la pasarela |

Respuestas de error de `POST /transactions`: 400 (cuerpo inválido), 404 (producto), 409 (sin stock), 429 (demasiados intentos). Todos los valores van en **centavos de COP**.

La especificación completa está en Swagger (`/docs`) y en JSON (`/docs-json`), que se puede importar en Postman.

## Modelo de datos

Cuatro tablas de DynamoDB con pago por uso. `npm run db:setup` las crea y carga los productos de prueba.

```mermaid
erDiagram
  PRODUCTS ||--o{ TRANSACTIONS : "se compra en"
  CUSTOMERS ||--o{ TRANSACTIONS : "paga"
  TRANSACTIONS ||--|| DELIVERIES : "tiene"
  PRODUCTS {
    string id PK
    string name
    string description
    int priceInCents
    int stock
    string imageUrl
  }
  CUSTOMERS {
    string email PK "en minúsculas"
    string id
    string fullName
    string phoneNumber
  }
  TRANSACTIONS {
    string id PK
    string reference
    string productId
    string customerId
    int quantity
    map amounts "producto, tarifa base, envío y total"
    string status "PENDING, APPROVED, DECLINED, VOIDED, ERROR"
    string gatewayTransactionId
    string createdAt
    string updatedAt
  }
  DELIVERIES {
    string transactionId PK
    string id
    string productId
    string customerId
    string recipientName
    string phoneNumber
    map address
    string status "PENDING, ASSIGNED, CANCELLED"
  }
```

## Decisiones

- **El stock se aparta al crear la transacción**, con una sola actualización condicional (`stock >= cantidad`). Así dos pagos al mismo tiempo no venden la misma unidad. Si el pago se rechaza o falla, las unidades vuelven.
- **Cerrar una transacción pasa una sola vez.** `updateIfPending` solo cambia una transacción que sigue en PENDING (condición en DynamoDB). Si dos consultas llegan juntas, solo una devuelve stock o asigna la entrega.
- **Una entrega por transacción.** Se crea en PENDING, pasa a ASSIGNED si el pago se aprueba y a CANCELLED si no.
- **Los tokens de aceptación son de un solo uso.** La pasarela rechaza un segundo pago con los mismos, así que el front los pide de nuevo en cada intento.
- **Tarifas:** tarifa base de 3.000 COP y envío de 8.000 COP, configurables (`BASE_FEE_IN_CENTS`, `DELIVERY_FEE_IN_CENTS`). El API recalcula el total: el del front solo se muestra.
- **Estado del pago:** el front consulta `GET /transactions/:id` cada 2 segundos, hasta 30 veces. Mientras siga PENDING, el API le pregunta a la pasarela.

## Seguridad

- **Datos de tarjeta:** se convierten en token en el navegador. El número y el CVC solo existen en el formulario; no van al API, a Redux ni a `localStorage`.
- **Validación estricta** con zod: el API rechaza campos desconocidos (por ejemplo, un número de tarjeta).
- **Firma de integridad** (SHA-256) en cada cobro. La llave privada y el secreto solo viven en el servidor, en variables de entorno.
- **Cabeceras de seguridad** con Helmet: HSTS, CSP, `nosniff`, `X-Frame-Options`, sin `X-Powered-By`.
- **CORS** solo para el dominio del front (`CORS_ORIGIN`).
- **Límite de peticiones:** 100 por minuto por cliente, y 10 intentos de pago por minuto.
- **Respuestas mínimas:** la transacción no devuelve el correo ni el teléfono del cliente.
- **Mensajes de error** del proveedor de tarjetas: el front muestra uno genérico, porque el original puede repetir datos de la tarjeta.
- **Accesibilidad:** detrás de un modal abierto, la página queda `inert`.

## Front

- React 19 + Redux Toolkit (Flux), con Vite.
- **Pasos** en el estado de Redux: `product → details → summary → result`.
- **Recuperación al recargar:** el progreso se guarda en `localStorage` (paso, producto, cantidad, datos de entrega y la transacción). Si la recarga ocurre en el resumen, se vuelve a pedir la tarjeta, porque su token no se guarda.
- **Tarjeta:** detección de marca (Visa empieza por 4; Mastercard por 51–55 o 2221–2720), algoritmo de Luhn, vencimiento y CVC.
- **Mobile first** desde 320 px (referencia: iPhone SE, 375 × 667), con flexbox, grid y variables CSS. Pasa a 2 y 3 columnas en pantallas grandes.
- **Imágenes** en SVG con tamaño fijo: pesan menos de 1 KB y no mueven la página al cargar.

## Cómo correrlo

Requiere **Node 24**.

### API

```bash
cd backend
cp .env.example .env    # llenar las llaves del sandbox
npm ci
npm run start:dev       # http://localhost:3000 y http://localhost:3000/docs
```

Con `DATABASE=memory` (por defecto) no hace falta AWS. Para usar DynamoDB: `DATABASE=dynamodb`, credenciales de AWS y `npm run db:setup`.

### Front

```bash
cd frontend
cp .env.example .env.local   # URL del API y llave pública
npm ci
npm run dev                  # http://localhost:5173
```

### Tarjetas de prueba del sandbox

| Número | Resultado |
|---|---|
| 4242 4242 4242 4242 | Aprobada |
| 4111 1111 1111 1111 | Rechazada |

Cualquier CVC de 3 dígitos y una fecha futura.

## Pruebas y cobertura

Todas con Jest. Si la cobertura baja del 80 %, la prueba falla, y GitHub Actions las corre en cada pull request.

```bash
cd backend && npm run test:cov && npm run test:e2e
cd frontend && npm run test:cov
```

| | Pruebas | Sentencias | Ramas | Funciones | Líneas |
|---|---|---|---|---|---|
| **Backend** | 115 unitarias + 9 e2e | 99,78 % | 93,26 % | 99,14 % | 99,74 % |
| **Front** | 84 | 100 % | 98,96 % | 100 % | 100 % |

- **Backend:** casos de uso con adaptadores en memoria; repositorios de DynamoDB con `aws-sdk-client-mock`; adaptador de la pasarela con `fetch` simulado; e2e con `supertest`.
- **Front:** Testing Library, incluido el flujo completo de los 5 pasos y retomar un pago después de recargar.
- **Fuera de la cobertura:** `main.ts`, los `*.module.ts`, `src/scripts/` y `runtimeConfig.ts`, porque solo arrancan la app, conectan piezas o leen variables de entorno.

Además, el flujo se probó contra el sandbox real: la tarjeta aprobada asigna la entrega y descuenta el stock; la rechazada lo devuelve.

## Despliegue

_Pendiente._ El plan en AWS:

- **Front:** S3 + CloudFront (HTTPS y cabeceras de seguridad).
- **API:** AWS Lambda + API Gateway.
- **Datos:** DynamoDB con pago por uso.
