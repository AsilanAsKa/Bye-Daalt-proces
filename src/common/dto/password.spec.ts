import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';
import { Password } from './validators';

class Dto {
  @Password()
  password!: string;
}

const errors = (password: string) =>
  validateSync(plainToInstance(Dto, { password })).length;

describe('Password', () => {
  it.each(['secret123', 'Нууц1234', 'a1234567'])('accepts %s', (p) =>
    expect(errors(p)).toBe(0),
  );
  it.each(['short1', '12345678', 'onlyletters', 'x'.repeat(72) + '1'])(
    'rejects %s',
    (p) => expect(errors(p)).toBeGreaterThan(0),
  );
});
