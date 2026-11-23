/**
 * The week as the suite's signature drawing (MicrocycleProfile of @trama/ui, plan 2.0 T5): for each day
 * the planned load as the outline and the load really done as the bar inside it, from @trama/method's
 * `weekLoads`. Days after today have no «done» yet; the match day is the amber mark.
 */
import { addDays, type MdLabel } from "@trama/method";
import type { ProfileDay } from "@trama/ui";

export function weekProfile(
  md: readonly (MdLabel | null)[],
  planned: readonly number[],
  real: readonly number[],
  monday: string,
  today: string,
  dayNames: readonly string[],
): ProfileDay[] {
  return Array.from({ length: 7 }, (_, d) => {
    const date = addDays(monday, d);
    const label = md[d] ?? dayNames[d] ?? "";
    return {
      label,
      planned: Math.round(planned[d] ?? 0),
      real: date <= today ? Math.round(real[d] ?? 0) : null,
      ...(md[d] === "MD" ? { match: true } : {}),
      ...(date === today ? { today: true } : {}),
    };
  });
}
