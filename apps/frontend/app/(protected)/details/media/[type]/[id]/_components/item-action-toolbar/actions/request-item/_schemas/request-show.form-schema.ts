import { z } from "zod";

export function selectedSeasonNumbers(
  values: Record<string, boolean | undefined>,
) {
  return Object.keys(values)
    .filter((key) => values[key] === true)
    .map(Number);
}

export const RequestShowFormSchema = z.object({
  requestedSeasons: z
    .partialRecord(z.string(), z.boolean().optional())
    .refine(
      (values) => selectedSeasonNumbers(values).length > 0,
      "Select a season",
    )
    .optional(),
});

export type RequestShowFormValues = z.infer<typeof RequestShowFormSchema>;
