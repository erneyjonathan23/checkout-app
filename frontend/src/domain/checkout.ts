export interface CustomerForm {
  fullName: string;
  email: string;
  phoneNumber: string;
}

export interface DeliveryForm {
  addressLine: string;
  city: string;
  region: string;
}

export interface Fees {
  baseFeeInCents: number;
  deliveryFeeInCents: number;
}

export interface Summary {
  productInCents: number;
  baseFeeInCents: number;
  deliveryFeeInCents: number;
  totalInCents: number;
}

export type FormErrors<T> = Partial<Record<keyof T, string>>;

/** Same rules as the API, so the customer sees mistakes before paying. */
export const validateCustomer = (
  customer: CustomerForm,
): FormErrors<CustomerForm> => {
  const errors: FormErrors<CustomerForm> = {};
  const fullName = customer.fullName.trim();
  if (fullName.length < 3 || fullName.length > 100) {
    errors.fullName = 'Escribe tu nombre completo';
  }
  const email = customer.email.trim();
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Revisa el correo';
  }
  if (!/^\+?\d{7,15}$/.test(customer.phoneNumber.replace(/\s/g, ''))) {
    errors.phoneNumber = 'Revisa el celular';
  }
  return errors;
};

export const validateDelivery = (
  delivery: DeliveryForm,
): FormErrors<DeliveryForm> => {
  const errors: FormErrors<DeliveryForm> = {};
  const address = delivery.addressLine.trim();
  if (address.length < 5 || address.length > 200) {
    errors.addressLine = 'Escribe la dirección completa';
  }
  const city = delivery.city.trim().length;
  if (city < 2 || city > 80) errors.city = 'Escribe la ciudad';
  const region = delivery.region.trim().length;
  if (region < 2 || region > 80) errors.region = 'Escribe el departamento';
  return errors;
};

export const hasErrors = (errors: object): boolean =>
  Object.keys(errors).length > 0;

/** Shown before paying; the API recalculates it and its total is final. */
export const summarize = (
  unitPriceInCents: number,
  quantity: number,
  fees: Fees,
): Summary => {
  const productInCents = unitPriceInCents * quantity;
  return {
    productInCents,
    ...fees,
    totalInCents:
      productInCents + fees.baseFeeInCents + fees.deliveryFeeInCents,
  };
};
