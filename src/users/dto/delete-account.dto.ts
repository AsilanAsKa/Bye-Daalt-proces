import { Text } from '../../common/dto/validators';

export class DeleteAccountDto {
  /** Current password, to confirm. */
  @Text(1, 72)
  password!: string;
}
