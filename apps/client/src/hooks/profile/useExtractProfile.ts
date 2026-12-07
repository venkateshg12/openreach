import { useMutation } from "@tanstack/react-query";
import { extractFromCv, extractFromText } from "@/api/outreach";

export const useExtractProfile = () =>
  useMutation({ mutationFn: (input: { file?: File; text?: string }) => (input.file ? extractFromCv(input.file) : extractFromText(input.text ?? "")) });
