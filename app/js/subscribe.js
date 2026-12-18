// Weekly newsletter sign-up before the Platform-API exists (spec 003, plan): the user picks festivals and sends a
// pre-filled mail from their own mailbox; the owner adds the line to NEWSLETTER_RECIPIENTS. No DOM here.

export function subscribeMail(address, festivals) {
  const ids = festivals.map((f) => f.id).join(',');
  const names = festivals.map((f) => f.name).join(', ');
  const subject = 'Tilmeld ugentlige nyheder';
  const body = [
    `Tilmeld mig de ugentlige nyheder (fredag kl. 17) for: ${names}.`,
    '',
    `festivaler: ${ids}`,
    '',
    'Skift festivaler eller afmeld: svar på en af nyhedsmailene.',
  ].join('\n');
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}
