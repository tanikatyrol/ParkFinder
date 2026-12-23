import { savedBy, vehicleChoices, vehicleKey, type VehicleChoice } from "@/lib/vehicles";
import type { LocalSession } from "@/lib/types";
import { useParking } from "../providers/ParkingProvider";

/** The vehicles on this phone, and which one a record belongs to. */
export function useVehicles() {
  const { vehicles, me } = useParking();
  const choices = vehicleChoices(vehicles, me);
  /** Nothing about vehicles is shown until there is more than one. */
  const several = choices.length > 1;
  const choiceFor = (session: LocalSession): VehicleChoice =>
    choices.find((c) => c.id === vehicleKey(session, vehicles, me)) ?? choices[0];
  return {
    choices,
    several,
    choiceFor,
    /** The vehicle's name, when it's worth saying. */
    nameFor: (session: LocalSession) => (several ? choiceFor(session).name : null),
    /** Who saved it, when it wasn't you. */
    savedBy: (session: LocalSession) => savedBy(session, vehicles, me),
  };
}
