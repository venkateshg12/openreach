import { useMutation } from "@tanstack/react-query";
import { changePassword } from "@/api/auth";
import type { ChangePasswordPayload } from "@/types/account.types";

export const useChangePassword = () => useMutation({ mutationFn: (input: ChangePasswordPayload) => changePassword(input) });
