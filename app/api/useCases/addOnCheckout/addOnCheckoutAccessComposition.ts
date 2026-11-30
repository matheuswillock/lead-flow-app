import { pendingActionRepository } from "@/app/api/infra/data/repositories/pendingAction/PendingActionRepository";
import { AddOnCheckoutAccessUseCase } from "./AddOnCheckoutAccessUseCase";

export const addOnCheckoutAccessUseCase = new AddOnCheckoutAccessUseCase(pendingActionRepository);
