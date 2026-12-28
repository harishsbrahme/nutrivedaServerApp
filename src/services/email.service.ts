import nodemailer from "nodemailer";

// Gmail needs a few seconds at most. A host that blocks mail ports must fail fast, not leave the app waiting
const transporter = nodemailer.createTransport({
    service: "gmail",
    auth: {
        user: process.env.EMAIL_USER,
        pass: process.env.EMAIL_PASSWORD
    },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000
});

/**
 * Sends one plain mail. With BREVO_API_KEY it goes over HTTPS, which hosts such as Render allow.
 * Without it, nodemailer uses Gmail over SMTP, and some hosts block those ports.
 */
export const sendEmail = async (to: string, subject: string, text: string) => {
    const from = process.env.EMAIL_FROM || process.env.EMAIL_USER;
    if (process.env.BREVO_API_KEY) {
        const reply = await fetch("https://api.brevo.com/v3/smtp/email", {
            method: "POST",
            headers: { "api-key": process.env.BREVO_API_KEY, "content-type": "application/json", accept: "application/json" },
            body: JSON.stringify({ sender: { name: "GharSe", email: from }, to: [{ email: to }], subject, textContent: text }),
            signal: AbortSignal.timeout(15000),
        });
        // The reply says what is wrong, for example a sender that is not verified. It goes to the server log only
        if (!reply.ok) throw new Error(`The email service answered ${reply.status}: ${(await reply.text()).slice(0, 300)}`);
        return reply.json();
    }
    return transporter.sendMail({ from, to, subject, text });
};
