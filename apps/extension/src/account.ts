// Export and delete for the extension's copy of Sidebar. Task 4 of plan 2A fills these in.
import type { DeleteResult } from "@sidebar/ui";

const NOT_BUILT = "Not built yet";
export const exportMyData = async (): Promise<string> => Promise.reject(new Error(NOT_BUILT));
export const deleteMyData = async (): Promise<DeleteResult> => Promise.reject(new Error(NOT_BUILT));
