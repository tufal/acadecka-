
const sendEmail = async ({ to, subject, text }) => {
    const {
        BREVO_API_KEY,
        BREVO_SENDER_EMAIL,
        BREVO_SENDER_NAME
    } = process.env;

    if (!BREVO_API_KEY || !BREVO_SENDER_EMAIL) {
        throw new Error("Brevo configuration missing");
    }

    const response = await fetch(
        "https://api.brevo.com/v3/smtp/email",
        {
            method: "POST",
            headers: {
                "api-key": BREVO_API_KEY,
                "Content-Type": "application/json",
                "accept": "application/json"
            },
            body: JSON.stringify({
                sender: {
                    name: BREVO_SENDER_NAME || "Acadexa",
                    email: BREVO_SENDER_EMAIL
                },
                to: [{ email: to }],
                subject,
                textContent: text
            })
        }
    );

    const data = await response.json().catch(() => ({}));

    if (!response.ok) {
        console.error("Brevo error:", data);
        throw new Error("Brevo email sending failed");
    }

    return data;
};

module.exports = sendEmail;
