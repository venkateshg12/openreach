export interface VerifyEmailPayload {
  userId: string;
  email: string;
  verificationToken: string;
}

export interface PasswordResetPayload {
  userId: string;
  email: string;
  resetToken: string;
}

// One draft for one founder. `sampleIdx` > 0 asks the model for a fresh version (regenerate).
export interface DraftPayload {
  draftId: string;
  sampleIdx: number;
}

// One approved draft to send now (or at its scheduled time: the job is delayed).
export interface SendPayload {
  draftId: string;
  // Live mode: the unverified address the user confirmed when scheduling it.
  confirmAddress?: string;
}
