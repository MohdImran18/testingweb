"use client";

import { FormEvent, useState } from "react";
import { formString } from "@/lib/form-values.cjs";
import { asRecord, asString } from "@/lib/json-guards.cjs";

export default function QuickContactForm() {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const data = new FormData(form);
    setBusy(true);
    setMessage("");
    setError(false);
    try {
      const fullName = formString(data, "fullName");
      const response = await fetch("/api/enquiries", {
        method: "POST",
        headers: { "Content-Type": "application/json", Accept: "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          fullName,
          email: formString(data, "email"),
          phone: formString(data, "phone"),
          useCase: "Website contact enquiry",
          comments: formString(data, "comments"),
          source: "website",
          sourcePage: window.location.pathname,
          formType: "blog-contact",
          formFields: {
            "Full Name": fullName,
            "Business Email": formString(data, "email"),
            "Phone Number": formString(data, "phone"),
            "Comments / Suggestions": formString(data, "comments"),
          },
        }),
      });
      const result: unknown = await response.json().catch(() => ({}));
      if (!response.ok) {
        throw new Error(
          asString(asRecord(result)?.error) || "Could not submit your enquiry. Please try again.",
        );
      }
      setMessage(`Thank you, ${fullName}. Your enquiry has been received.`);
      form.reset();
    } catch (e) {
      setError(true);
      setMessage(e instanceof Error ? e.message : "Could not submit your enquiry.");
    } finally {
      setBusy(false);
    }
  }

  /** `onSubmit` is typed as void-returning; run the async handler and keep its
   * rejections inside the component's own error state. */
  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    void submit(event);
  }

  return (
    <section className="cb-global-contact">
      <div className="cb-global-contact-inner">
        <span className="cb-global-contact-kicker">START A CONVERSATION</span>
        <h2>Tell us about your waterway project.</h2>
        <p>Share your contact details and our team will get in touch.</p>
        <form onSubmit={handleSubmit}>
          <label>
            <span>Full name</span>
            <input
              name="fullName"
              type="text"
              autoComplete="name"
              placeholder="Your full name"
              required
            />
          </label>
          <label>
            <span>Business email</span>
            <input
              name="email"
              type="email"
              autoComplete="email"
              placeholder="name@company.com"
              required
            />
          </label>
          <label>
            <span>Phone number</span>
            <input
              name="phone"
              type="tel"
              autoComplete="tel"
              placeholder="Enter phone number"
              required
            />
          </label>
          <label className="cb-comment-suggestion-field">
            <textarea
              name="comments"
              rows={3}
              maxLength={3000}
              placeholder="Any comments or suggestions?"
            />
          </label>
          <button type="submit" disabled={busy}>
            {busy ? "Sending…" : "Send enquiry ↗"}
          </button>
          {message && (
            <p className={`form-feedback ${error ? "is-error" : "is-success"}`} role="status">
              {message}
            </p>
          )}
        </form>
      </div>
    </section>
  );
}
