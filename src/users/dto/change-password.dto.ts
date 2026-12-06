import { Password, Text } from '../../common/dto/validators';

export class ChangePasswordDto {
  @Text(1, 72)
  currentPassword!: string;

  @Password()
  newPassword!: string;
}
