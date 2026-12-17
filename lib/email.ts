import "server-only";

const FROM = "LibriDen <hello@libri-den.com>";

// Sends one email through Resend's HTTP API. Returns whether it was accepted
// rather than throwing: callers send email as a side effect of something
// that has already succeeded (eg an approval that's committed), and a failed
// send shouldn't undo or error that -- the admin page still offers the
// copy-the-link fallback.
export async function sendEmail(opts: { to: string; subject: string; text: string; html: string }): Promise<boolean> {
  const apiKey = process.env.RESEND_API_KEY;
  if (!apiKey) {
    console.warn("RESEND_API_KEY isn't set -- email not sent:", opts.subject);
    return false;
  }
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: FROM, to: [opts.to], subject: opts.subject, text: opts.text, html: opts.html }),
    });
    if (!res.ok) {
      console.error("Resend rejected email:", res.status, await res.text().catch(() => ""));
      return false;
    }
    return true;
  } catch (err) {
    console.error("Resend request failed:", err);
    return false;
  }
}

function escapeHtml(s: string) {
  return s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

export function approvalEmail(name: string, signupUrl: string) {
  const text = `Hi ${name},

Your request to join LibriDen has been approved. Create your account here:

${signupUrl}

The link has your invite code built in and works once.

-- LibriDen`;
  const html = `<div style="font-family:Georgia,serif;font-size:16px;line-height:1.6;color:#3a2a14;max-width:480px">
<p>Hi ${escapeHtml(name)},</p>
<p>Your request to join <b>LibriDen</b> has been approved.</p>
<p><a href="${escapeHtml(signupUrl)}" style="display:inline-block;background:#b8862a;color:#fff;text-decoration:none;padding:10px 22px;border-radius:999px;font-family:Arial,sans-serif;font-weight:bold">Create your account</a></p>
<p style="font-size:14px;color:#6b5a3e">The link has your invite code built in and works once. If the button doesn't work, paste this into your browser:<br>${escapeHtml(signupUrl)}</p>
</div>`;
  return { subject: "You're in -- create your LibriDen account", text, html };
}
