import { isProduction } from "./env";
import { logEvent } from "./logger";

export interface MailDeliveryResult {
  sent: boolean;
  providerConfigured: boolean;
  devPreviewUrl?: string;
}

/**
 * Transactional email boundary.
 * Batch 3 connects a real provider (Resend / Postmark with SPF/DKIM/DMARC).
 * Until then, production never leaks tokens in HTTP JSON and never claims email was sent.
 */
export async function sendVerificationEmail(params: {
  to: string;
  verifyUrl: string;
  requestId: string;
}): Promise<MailDeliveryResult> {
  if (!isProduction()) {
    console.info(`[DEV MAIL] Verify email for ${params.to}: ${params.verifyUrl}`);
    return { sent: false, providerConfigured: false, devPreviewUrl: params.verifyUrl };
  }
  logEvent("warn", "mailer.verification_skipped_no_provider", {
    requestId: params.requestId,
    recipientDomain: params.to.split("@")[1] ?? "unknown",
  });
  return { sent: false, providerConfigured: false };
}

export async function sendPasswordResetEmail(params: {
  to: string;
  resetUrl: string;
  requestId: string;
}): Promise<MailDeliveryResult> {
  if (!isProduction()) {
    console.info(`[DEV MAIL] Password reset for ${params.to}: ${params.resetUrl}`);
    return { sent: false, providerConfigured: false, devPreviewUrl: params.resetUrl };
  }
  logEvent("warn", "mailer.reset_skipped_no_provider", {
    requestId: params.requestId,
    recipientDomain: params.to.split("@")[1] ?? "unknown",
  });
  return { sent: false, providerConfigured: false };
}
