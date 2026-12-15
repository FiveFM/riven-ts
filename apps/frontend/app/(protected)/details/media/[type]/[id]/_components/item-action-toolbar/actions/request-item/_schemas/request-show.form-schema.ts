import { z } from "zod";

export function selectedSeasonNumbers(
  values: Record<string, boolean | undefined>,
) {
  return Object.keys(values)
    .filter((key) => values[key] === true)
    .map(Number);
}

// Season zero represents specials. GraphQL Int is signed and 32-bit.
const seasonKey = z
  .string()
  .regex(/^(?:0|[1-9]\d*)$/u)
  .refine((key) => Number(key) <= 2_147_483_647);

export const RequestShowFormSchema = z.object({
  requestedSeasons: z
    .partialRecord(seasonKey, z.boolean().optional())
    .refine(
      (values) => selectedSeasonNumbers(values).length > 0,
      "Select a season",
    ),
});

export type RequestShowFormValues = z.infer<typeof RequestShowFormSchema>;
