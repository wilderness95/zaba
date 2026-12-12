import { isValidBarcode, parseOffQuantity, toOffProduct } from '../off';

describe('parseOffQuantity', () => {
  it('reads common package sizes', () => {
    expect(parseOffQuantity('330 g')).toEqual({ qty: 330, unit: 'g' });
    expect(parseOffQuantity('1 L')).toEqual({ qty: 1000, unit: 'ml' });
    expect(parseOffQuantity('1,5 l')).toEqual({ qty: 1500, unit: 'ml' });
    expect(parseOffQuantity('500ml')).toEqual({ qty: 500, unit: 'ml' });
    expect(parseOffQuantity('6 x 40 g')).toEqual({ qty: 240, unit: 'g' });
    expect(parseOffQuantity('1 kg')).toEqual({ qty: 1000, unit: 'g' });
    expect(parseOffQuantity('10 db')).toEqual({ qty: 10, unit: 'db' });
    expect(parseOffQuantity('nagy kiszerelés')).toBeNull();
    expect(parseOffQuantity(undefined)).toBeNull();
  });
});

describe('toOffProduct', () => {
  it('prefers the Hungarian name and converts kJ when kcal is missing', () => {
    const p = toOffProduct({
      code: '5998200450012',
      product_name: 'Sour cream',
      product_name_hu: 'Tejföl 20%',
      brands: 'Mizo, Sole',
      quantity: '330 g',
      nutriments: { energy_100g: 836.8, proteins_100g: 2.8, carbohydrates_100g: '3,5', fat_100g: 20 },
    });
    expect(p).toEqual({
      code: '5998200450012',
      name: 'Tejföl 20%',
      brand: 'Mizo',
      packageQty: 330,
      unit: 'g',
      kcalPer100: 200,
      protein: 2.8,
      carbs: 3.5,
      fat: 20,
    });
  });

  it('reads search-a-licious brand arrays', () => {
    expect(toOffProduct({ code: '04576198', product_name: 'Tejföl', brands: ['xx:Milfina'] })?.brand).toBe('Milfina');
  });

  it('rejects products without a name', () => {
    expect(toOffProduct({ code: '123' })).toBeNull();
  });
});

describe('isValidBarcode', () => {
  it('checks the check digit', () => {
    expect(isValidBarcode('4006381333931')).toBe(true);
    expect(isValidBarcode('4006381333932')).toBe(false);
    expect(isValidBarcode('96385074')).toBe(true);
    expect(isValidBarcode('abc')).toBe(false);
  });
});
