import { z } from 'zod';

/** Guard for operations that remove or replace something the user has (rollback, deleting a secret or a
 *  mailbox). The model must pass the literal `true`, which surfaces the call in its reasoning; the API is the
 *  real gate. */
export const confirmRequired = {
  confirm: z.literal(true).describe(
    'Must be exactly `true`. Confirms the user was told what this changes and approved it.',
  ),
};
