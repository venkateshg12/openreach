export enum appErrorCode {
    InvalidAccessToken = "InvalidAccessToken",
    Forbidden = "ForbiddenAccess",
    TokenExpired = "TOKEN_EXPIRED",
    // Gmail (copied from the e-commerce Gmail sender)
    GmailNotConfigured = "GMAIL_NOT_CONFIGURED",
    GmailNotConnected = "GMAIL_NOT_CONNECTED",
    GmailAuthInvalid = "GMAIL_AUTH_INVALID",
    GmailSendFailed = "GMAIL_SEND_FAILED",
    // openReach
    ProfileRequired = "PROFILE_REQUIRED",
    SendCapReached = "SEND_CAP_REACHED",
    SendBlocked = "SEND_BLOCKED",
    AddressUnconfirmed = "ADDRESS_UNCONFIRMED",
}
