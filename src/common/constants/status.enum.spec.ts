import {
  MenuTypeEnum,
  StatusEnum,
  menuTypeEnumTransformer,
  statusEnumTransformer,
} from './status.enum.js';

describe('Enum MySQL transformers (Python DB compatibility)', () => {
  it('maps StatusEnum between 0/1 and MySQL enum disabled/enabled', () => {
    expect(statusEnumTransformer.to(StatusEnum.DISABLED)).toBe('disabled');
    expect(statusEnumTransformer.to(StatusEnum.ENABLED)).toBe('enabled');
    expect(statusEnumTransformer.from('disabled')).toBe(StatusEnum.DISABLED);
    expect(statusEnumTransformer.from('enabled')).toBe(StatusEnum.ENABLED);
  });

  it('maps MenuTypeEnum between 1/2 and MySQL enum menu/button', () => {
    expect(menuTypeEnumTransformer.to(MenuTypeEnum.MENU)).toBe('menu');
    expect(menuTypeEnumTransformer.to(MenuTypeEnum.BUTTON)).toBe('button');
    expect(menuTypeEnumTransformer.from('menu')).toBe(MenuTypeEnum.MENU);
    expect(menuTypeEnumTransformer.from('button')).toBe(MenuTypeEnum.BUTTON);
  });
});
