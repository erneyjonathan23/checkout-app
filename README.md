# Checkout de producto con pago con tarjeta

Tienda de una sola página donde la persona elige un producto, paga con tarjeta de crédito en un ambiente sandbox y recibe el resultado, con el stock actualizado.

| | |
|---|---|
| **App** | <https://d12gyje7a7f48b.cloudfront.net> |
| **API** | <https://d12gyje7a7f48b.cloudfront.net/api> (por ejemplo, [`/api/products`](https://d12gyje7a7f48b.cloudfront.net/api/products)) |
| **Documentación del API (Swagger)** | <https://d12gyje7a7f48b.cloudfront.net/api/docs> (local: <http://localhost:3000/docs>) |
| **Postman** | [`postman/checkout-api.postman_collection.json`](postman/checkout-api.postman_collection.json), con `baseUrl` = `https://d12gyje7a7f48b.cloudfront.net/api` |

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
- [Uso de IA](#uso-de-ia)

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
  SPA -- "2. token + datos" --> CF[CloudFront]
  CF -- "/*" --> S3[(S3: la app)]
  CF -- "/api/*" --> GW[HTTP API] --> API[Lambda: API Nest.js]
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
| POST | `/webhooks/payments` | Aviso firmado de la pasarela cuando un pago cambia (401 si la firma no es válida) |

Respuestas de error de `POST /transactions`: 400 (cuerpo inválido), 404 (producto), 409 (sin stock), 429 (demasiados intentos). Todos los valores van en **centavos de COP**.

La especificación completa está en Swagger (`/docs`) y en JSON (`/docs-json`).

**Postman:** [`postman/checkout-api.postman_collection.json`](postman/checkout-api.postman_collection.json) recorre el flujo completo en orden (productos → términos → token de la tarjeta → pago → estado), guarda cada id para la siguiente petición y valida las respuestas. Solo hay que llenar `baseUrl`, `paymentApiUrl` y `publicKey`.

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
- **Clientes y entregas sin rutas propias.** Se crean dentro de `POST /transactions` (el cliente se guarda o actualiza por correo) y la entrega se consulta en `GET /transactions/:id`. No hay `GET /customers` ni `GET /deliveries` públicos porque expondrían datos personales sin autenticación.
- **Los tokens de aceptación son de un solo uso.** La pasarela rechaza un segundo pago con los mismos, así que el front los pide de nuevo en cada intento.
- **Tarifas:** tarifa base de 3.000 COP y envío de 8.000 COP, configurables (`BASE_FEE_IN_CENTS`, `DELIVERY_FEE_IN_CENTS`). El API recalcula el total: el del front solo se muestra.
- **Estado del pago:** el front consulta `GET /transactions/:id` cada 2 segundos, hasta 30 veces. Mientras siga PENDING, el API le pregunta a la pasarela.
- **Webhook:** si la persona cierra la página, la pasarela avisa a `POST /webhooks/payments` y el pago se cierra igual (stock y entrega incluidos). El API verifica la firma (SHA-256 con el secreto de eventos) y que el aviso coincida con el pago guardado: id de la pasarela y monto. Así no sirve reenviar un aviso real de otro pago. Los avisos repetidos no cambian nada. La URL se registra en el panel del comercio; como la cuenta del sandbox es compartida, no la registramos ahí.

## Seguridad

- **Datos de tarjeta:** se convierten en token en el navegador. El número y el CVC solo existen en el formulario; no van al API, a Redux ni a `localStorage`.
- **Validación estricta** con zod: el API rechaza campos desconocidos (por ejemplo, un número de tarjeta).
- **Firma de integridad** (SHA-256) en cada cobro, y verificación de la firma de cada aviso del webhook. La llave privada y los secretos solo viven en el servidor, en variables de entorno.
- **Cabeceras de seguridad** con Helmet: HSTS, CSP, `nosniff`, `X-Frame-Options`, sin `X-Powered-By`.
- **CORS** solo para el dominio del front (`CORS_ORIGIN`).
- **Límite de peticiones:** 100 por minuto por cliente, y 10 intentos de pago por minuto. En AWS se cuenta por la IP real de la persona (la que informa CloudFront), y el API Gateway pone además un tope general de 20 peticiones por segundo.
- **El API solo responde a través de CloudFront:** CloudFront le agrega un secreto a cada petición y el API rechaza (403) las que llegan sin él, así nadie se salta las cabeceras de seguridad ni el límite.
- **CSP del sitio:** el navegador solo puede hablar con el propio dominio y, para crear el token de la tarjeta, con la pasarela de pagos. También `Permissions-Policy`, `Cross-Origin-Opener-Policy` y `Cross-Origin-Resource-Policy`, HSTS de 2 años y `X-Frame-Options: DENY`.
- **Mínimo privilegio en AWS:** la Lambda solo puede leer, crear y actualizar registros de sus 4 tablas (nunca borrar), el bucket es privado y solo CloudFront lo lee.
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
cd infra && npm run test:cov
```

| | Pruebas | Sentencias | Ramas | Funciones | Líneas |
|---|---|---|---|---|---|
| **Backend** | 158 unitarias + 11 e2e | 99,66 % | 94,63 % | 98,6 % | 99,8 % |
| **Front** | 86 | 100 % | 99,03 % | 100 % | 100 % |
| **Infraestructura (CDK)** | 21 | 100 % | 100 % | 100 % | 100 % |

- **Backend:** casos de uso con adaptadores en memoria; repositorios de DynamoDB con `aws-sdk-client-mock`; adaptador de la pasarela con `fetch` simulado; e2e con `supertest`.
- **Front:** Testing Library, incluido el flujo completo de los 5 pasos y retomar un pago después de recargar.
- **Infraestructura:** pruebas de la plantilla de CloudFormation: tablas, permisos mínimos, cabeceras, que el API solo se alcance por CloudFront, etc.
- **Lambda:** el handler se prueba con un evento de API Gateway simulado.
- **Fuera de la cobertura:** `main.ts`, los `*.module.ts`, `src/scripts/` y `runtimeConfig.ts`, porque solo arrancan la app, conectan piezas o leen variables de entorno.

Además, el flujo se probó contra el sandbox real: la tarjeta aprobada asigna la entrega y descuenta el stock; la rechazada lo devuelve.

## Despliegue

Todo en AWS, definido como código con CDK (`infra/`), en `us-east-2` (la región principal de la cuenta):

| Pieza | Servicio | Por qué |
|---|---|---|
| App (React) | S3 privado + CloudFront | HTTPS, caché en el borde y cabeceras de seguridad |
| API (Nest.js) | Lambda (Node 24, ARM) + API Gateway HTTP API, en `/api` del mismo dominio | Sin servidores que mantener; sin CORS porque comparte dominio con la app |
| Datos | DynamoDB bajo demanda | Sin costo fijo; las actualizaciones condicionales cuidan el stock |
| Costos | AWS Budgets (opcional) | Correo antes de pasar el presupuesto del mes |

Con el tráfico de una prueba, todo queda dentro de la capa gratuita o cuesta centavos de dólar al mes. No hay VPC ni NAT Gateway.

### Cómo desplegar

Requiere Node 24, la [AWS CLI](https://aws.amazon.com/cli/) con una sesión iniciada (`aws login`) y `backend/.env` con las llaves. Usa la región configurada en la AWS CLI (o `DEPLOY_REGION`).

```bash
ALERT_EMAIL=tu@correo.com scripts/deploy.sh
```

El script compila el API y la app, crea o actualiza el stack, carga los productos y comprueba que `/api/products` responda. Al final imprime las URLs. La primera vez tarda unos 10 minutos por CloudFront.

- `scripts/deploy.sh --synth` genera la plantilla sin tocar AWS.
- `scripts/destroy.sh` borra todo lo creado.

**Llaves:** se leen de `backend/.env` (que no está en git) y quedan como variables de entorno de la Lambda, cifradas en reposo. Para producción se usaría AWS Secrets Manager.

## Uso de IA

Usé un asistente de IA en la terminal (Claude Code) como pareja de programación. Yo definí el alcance, tomé las decisiones, revisé cada cambio y probé la app; el asistente propuso diseños, escribió la mayor parte del código y las pruebas, y ejecutó los comandos.

### Cómo trabajé

1. **Contexto antes que código.** Primero le pedí analizar el enunciado completo: requisitos, rúbrica, riesgos (llaves en un repositorio público, la cuenta del sandbox compartida, el stock con pagos simultáneos) y qué podía haber cambiado desde que se escribió la prueba.
2. **Decisiones abiertas, resueltas antes de programar.** Acordamos el stack (Nest.js, React con Redux), la base de datos (DynamoDB, por costo y por las actualizaciones condicionales), las tarifas, el orden de trabajo según el plazo y qué bonos valía la pena hacer.
3. **Validar supuestos contra el sistema real.** Antes de integrar, comprobamos con una sola consulta que el sandbox siguiera respondiendo con las llaves del enunciado.
4. **Una rama y un pull request por funcionalidad.** Doce pull requests, de la estructura hexagonal al despliegue. Revisé cada uno y lo fusioné yo, siempre con las pruebas pasando (desde el quinto, también en CI).
5. **Iterar con lo que veía al probar.** Las mejoras de la interfaz y las validaciones salieron de usar la app desplegada, no de suposiciones.

### Decisiones que tomé yo

- **Alcance según el plazo:** primero lo que suma puntos base (flujo, API, cobertura, despliegue) y después los bonos; de los extras propuestos, elegí el webhook de pagos y la colección de Postman.
- **DynamoDB en vez de Postgres:** sin costo fijo y sin NAT Gateway (unos 30 USD al mes), con actualizaciones condicionales para el stock.
- **No conservar la tarjeta al volver a "Cambiar datos":** lo consulté y lo dejé así, porque no guardar el número ni el CVC es lo recomendado (PCI DSS).
- **Sin rutas públicas de clientes ni de entregas:** expondrían datos personales sin autenticación; la entrega se consulta dentro de la transacción.
- **Qué pulir de la interfaz:** el indicador de pasos, la paleta sin saltos de color y los errores en el campo exacto salieron de mis pruebas como usuario.

### Reglas que le puse al asistente

- Las llaves del sandbox (que vienen en el enunciado) solo viven en un `.env` local fuera de git y en variables de entorno de AWS. Revisé el historial completo: no hay ninguna llave privada en el repositorio.
- No entrar ni modificar el panel compartido del sandbox: integración solo por API.
- Contar antes qué cuesta o qué publica una acción (crear el repositorio público, desplegar) y esperar mi visto bueno.
- Más del 80 % de cobertura como condición, no como meta: Jest falla por debajo de ese umbral.

### Cómo verifiqué lo que generó

- **Pruebas automáticas:** unitarias y e2e en el backend, de componentes en el front y de la plantilla de infraestructura, más CI en cada pull request.
- **Contra el sandbox real:** pagos aprobados y rechazados, el stock que sube y baja, y el formato real de los errores de la pasarela.
- **En la app desplegada:** hice yo mismo el pago de punta a punta y revisé la consola, las cabeceras de seguridad y que el API no se pueda llamar sin pasar por CloudFront.
- **Contra el enunciado:** una revisión punto por punto de requisitos y rúbrica antes de entregar.

### Lo que encontró la revisión, y no la primera versión

| Hallazgo | Cómo apareció | Qué se cambió |
|---|---|---|
| Los tokens de aceptación de la pasarela son de un solo uso | Prueba contra el sandbox | El front los pide de nuevo en cada intento de pago |
| La Lambda no arrancaba (Node 24 ya no acepta handlers con callback, y Nest 12 es ESM) | Prueba de humo al desplegar | Handler `async` y `--experimental-require-module` |
| Un nombre de tarjeta de 4 letras pasaba el formulario y la pasarela lo rechazaba con un mensaje genérico | Probando yo la app desplegada | Mínimo de 5 caracteres y el error de la pasarela en el campo exacto |
| El paso al resumen saltaba de blanco a verde oscuro | Probando yo la app desplegada | Resumen en verde claro, franja común y transiciones |
| El número de la tarjeta se borraba al volver a "Cambiar datos" | Probando yo la app | Lo dejé así a propósito: no guardar el número ni el CVC es lo recomendado (PCI DSS) |

### Qué haría distinto

- **Comparar desde el principio las reglas del formulario con las de la pasarela.** El mínimo de 5 caracteres del nombre apareció tarde, probando a mano.
- **Probar la app desplegada antes.** Los hallazgos de interfaz salieron al usarla en la nube; desplegar una primera versión mínima el primer día los habría adelantado.
- **Agregar pruebas de punta a punta en el navegador** (por ejemplo, Playwright contra el sandbox) además de las pruebas de componentes.

### Qué aprendí del proceso

La IA acelera mucho la escritura de código y pruebas, pero las decisiones que más pesan en esta prueba (no vender dos veces la misma unidad, no guardar datos de la tarjeta, qué datos expone el API, cuánto cuesta la infraestructura) necesitaron criterio y verificación humana. Los errores más útiles no los encontraron las pruebas automáticas, sino probar el producto como lo usaría una persona.
