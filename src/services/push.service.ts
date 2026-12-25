import { cert, initializeApp } from "firebase-admin/app";
import { getMessaging } from "firebase-admin/messaging";

// FIREBASE_SERVICE_ACCOUNT is the service account JSON from the Firebase console, on one line.
// Without it nothing is pushed to phones, but notifications still reach the in-app list.
const account = process.env.FIREBASE_SERVICE_ACCOUNT;
const app = account ? initializeApp({ credential: cert(JSON.parse(account)) }) : null;
const dryRun = process.env.PUSH_DRY_RUN === "true";

export const pushIsOn = app !== null || dryRun;

/** Sends one message to many phones. `badTokens` are phones that no longer exist and should be forgotten. */
export const sendPush = async (tokens: string[], title: string, body: string, image: string, data: Record<string, string>) => {
    if (!app) {
        return { delivered: dryRun ? tokens.length : 0, failed: 0, badTokens: [] as string[] };
    }
    let delivered = 0;
    const badTokens: string[] = [];
    for (let start = 0; start < tokens.length; start += 500) {
        const batch = tokens.slice(start, start + 500);
        const result = await getMessaging(app).sendEachForMulticast({ tokens: batch, notification: { title, body, ...(image ? { imageUrl: image } : {}) }, data, android: { priority: "high" } });
        delivered += result.successCount;
        result.responses.forEach((response, index) => {
            const code = response.error?.code;
            if (code === "messaging/registration-token-not-registered" || code === "messaging/invalid-registration-token") {
                badTokens.push(batch[index]!);
            }
        });
    }
    return { delivered, failed: tokens.length - delivered, badTokens };
};
