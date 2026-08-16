const fs = require("fs");
const path = require("path");

// Azure Static Web Apps calls this function right after someone signs in,
// before deciding what they're allowed to see. Whatever role names we return
// here are the roles staticwebapp.config.json checks against — we return
// ["authorized"] for anyone on the allowlist, and [] (no special access) for
// everyone else, which the config then routes to the 403 page.
module.exports = async function (context, req) {
  const body = req.body || {};
  const userDetails = (body.userDetails || "").toLowerCase().trim();

  // Some providers put the email in a claim rather than (or in addition to) userDetails.
  const claimEmails = (body.claims || [])
    .filter((c) => /email|preferred_username|upn/i.test(c.typ || ""))
    .map((c) => String(c.val || "").toLowerCase().trim());

  const candidateEmails = [userDetails, ...claimEmails].filter(Boolean);

  let allowedEmails = [];
  try {
    const listPath = path.join(__dirname, "..", "allowlist.json");
    const parsed = JSON.parse(fs.readFileSync(listPath, "utf8"));
    allowedEmails = (parsed.allowedEmails || []).map((e) => String(e).toLowerCase().trim());
  } catch (e) {
    context.log.error("Could not read allowlist.json — denying access by default.", e);
    context.res = { status: 200, body: { roles: [] } };
    return;
  }

  const isAllowed = candidateEmails.some((email) => allowedEmails.includes(email));

  context.res = {
    status: 200,
    body: { roles: isAllowed ? ["authorized"] : [] },
  };
};
