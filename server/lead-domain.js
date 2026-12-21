'use strict';

/** Create lead domain mappers with runtime dependencies supplied by the API. */
function createLeadDomain({ clean, randomUUID, now }) {
  if (typeof clean !== 'function' || typeof randomUUID !== 'function' || typeof now !== 'function') {
    throw new TypeError('Lead domain requires clean, randomUUID and now functions.');
  }

  function leadFromPayload(body, source = 'website') {
    const cleanFields = body.formFields && typeof body.formFields === 'object' && !Array.isArray(body.formFields)
      ? Object.fromEntries(Object.entries(body.formFields).slice(0, 40).map(([key, value]) => [clean(key, 120), clean(value, 2000)])) : {};
    return {
      id: randomUUID(), createdAt: now(), updatedAt: now(),
      fullName: clean(body.fullName || body.name, 120), email: clean(body.email, 254).toLowerCase(),
      phone: clean(body.phone, 40), company: clean(body.company, 160), jobTitle: clean(body.jobTitle, 120),
      country: clean(body.country, 100), region: clean(body.region, 100), industry: clean(body.industry, 120),
      waterbodyType: clean(body.waterbodyType, 100), cleaningNeeds: Array.isArray(body.cleaningNeeds) ? body.cleaningNeeds.map(value => clean(value, 120)).slice(0, 10) : [],
      waterbodyName: clean(body.waterbodyName, 200), area: clean(body.area, 40), areaUnit: clean(body.areaUnit, 40),
      projectTimeline: clean(body.projectTimeline, 100), projectDetails: clean(body.projectDetails, 3000),
      consent: body.consent === true, useCase: clean(body.useCase || body.message, 5000), comments: clean(body.comments, 3000),
      sourcePage: clean(body.sourcePage, 300), formId: clean(body.formId, 120), formType: clean(body.formType, 120) || 'website-enquiry',
      formFields: cleanFields, source, status: 'new', assignedTo: '', followUpAt: '', notes: [], emailNotification: 'pending'
    };
  }

  function normalizeLeadUpdate(body, current) {
    const allowed = ['fullName','email','phone','company','jobTitle','country','region','industry','useCase','status','assignedTo','followUpAt','source','projectDetails'];
    const updated = { ...current, updatedAt: now() };
    for (const key of allowed) if (body[key] !== undefined) updated[key] = clean(body[key], key === 'useCase' || key === 'projectDetails' ? 5000 : 1000);
    if (body.note && clean(body.note, 3000)) updated.notes = [...(Array.isArray(updated.notes) ? updated.notes : []), { id: randomUUID(), text: clean(body.note, 3000), createdAt: now(), by: clean(body.noteBy, 160) }];
    return updated;
  }

  return { leadFromPayload, normalizeLeadUpdate };
}

module.exports = { createLeadDomain };
