import { startOrderWorker } from "@/jobs/workers/order";
import { loadEnvironment, onShutdown } from "./runtime";
loadEnvironment();
onShutdown(startOrderWorker());
