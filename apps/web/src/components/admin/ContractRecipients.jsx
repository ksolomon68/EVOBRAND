import React from 'react';

export function deliveryWarning(result) {
  return result.failedRecipients?.length
    ? 'Agreement saved. Email failed for ' + result.failedRecipients.join(', ') + '. Check delivery before resending.'
    : '';
}

export default function ContractRecipients({ value, onChange, billing = true, inputClass, labelClass }) {
  return (
    <fieldset className="grid gap-4 mb-6 min-w-0">
      <legend className="text-[#22c8e5] text-xs uppercase tracking-wider font-bold mb-4">Additional recipients</legend>
      <label>
        <span className={labelClass}>CC for review (optional)</span>
        <textarea className={inputClass} rows={2} placeholder="legal@example.com, manager@example.com"
          value={value.reviewEmails || ''} onChange={e => onChange({ ...value, reviewEmails: e.target.value })} />
        <span className="block text-xs text-white/65 mt-1">Separate up to 20 addresses with commas. Each receives a private copy for review. Only the primary recipient can sign.</span>
      </label>
      {billing && <label>
        <span className={labelClass}>Billing email (optional)</span>
        <input type="email" className={inputClass} placeholder="accounts@example.com"
          value={value.billingEmail || ''} onChange={e => onChange({ ...value, billingEmail: e.target.value })} />
        <span className="block text-xs text-white/65 mt-1">Stripe emails invoices to this address. Leave blank to use the signer’s email.</span>
      </label>}
    </fieldset>
  );
}
