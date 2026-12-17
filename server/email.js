"use strict";

/** Email notification adapter for website and manually-created enquiries. */
function createEmailService({ transporter, NOTIFY_TO, htmlEscape }) {
  async function sendEnquiryEmail(enquiry, channel = "Website") {
    if (!transporter) {
      console.warn("SMTP is not configured; enquiry saved but email notification was not sent.");
      return false;
    }
    const fields = [
      ["Enquiry ID", enquiry.id],
      ["Received via", channel],
      ["Customer", enquiry.fullName],
      ["Company", enquiry.company],
      ["Email", enquiry.email],
      ["Phone", enquiry.phone],
      ["Job title", enquiry.jobTitle],
      ["Country", enquiry.country],
      ["Region / City", enquiry.region],
      ["Industry", enquiry.industry],
      ["Waterbody type", enquiry.waterbodyType],
      [
        "Cleaning needs",
        Array.isArray(enquiry.cleaningNeeds) ? enquiry.cleaningNeeds.join(", ") : "",
      ],
      ["Waterbody name", enquiry.waterbodyName],
      ["Area", enquiry.area ? `${enquiry.area} ${enquiry.areaUnit || ""}` : ""],
      ["Project timeline", enquiry.projectTimeline],
      ["Project details", enquiry.projectDetails],
      ["Any comments or suggestions", enquiry.comments],
      [
        "Interest / message",
        enquiry.useCase || enquiry.projectDetails || enquiry.formType || "General enquiry",
      ],
      ["Form type", enquiry.formType],
      ["Form ID", enquiry.formId],
      ["Source page", enquiry.sourcePage || "Manual entry"],
      ["Received at", enquiry.createdAt],
      ...Object.entries(enquiry.formFields || {})
        .slice(0, 40)
        .map(([key, value]) => [`Form field: ${key}`, value]),
    ];
    const text = fields.map(([label, value]) => `${label}: ${value || "-"}`).join("\n");
    await transporter.sendMail({
      from: process.env.SMTP_FROM || process.env.SMTP_USER,
      to: NOTIFY_TO,
      subject: `New Clearbot enquiry: ${enquiry.fullName || "New lead"} (${String(enquiry.id).slice(0, 8)})`,
      text,
      html: `<div style="font-family:Arial,sans-serif;max-width:680px"><h2 style="color:#07566b">New Clearbot enquiry</h2><table cellpadding="9" cellspacing="0" style="border-collapse:collapse;width:100%">${fields.map(([label, value]) => `<tr><td style="background:#f2f7f8;border-bottom:1px solid #dae7e9;font-weight:bold;width:150px">${htmlEscape(label)}</td><td style="border-bottom:1px solid #dae7e9">${htmlEscape(value || "-")}</td></tr>`).join("")}</table><p style="color:#667">Open the Clearbot Admin Panel to manage this lead.</p></div>`,
    });
    return true;
  }
  return { sendEnquiryEmail };
}

module.exports = { createEmailService };
