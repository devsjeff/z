-- Replace the old managed publication offer with web-address guidance.
-- Keep the stable slug and configured price so existing project references and
-- founder-approved pricing remain intact. Any third-party registration or
-- platform services are selected and paid for separately by the client.

update public.service_packages
set name = 'Website Launch Guidance',
    description = 'Everything in Basic, plus personal guidance for choosing a web address and preparing to publish.',
    features = array[
      'Everything in Basic HTML Website',
      'Personal guidance for choosing a custom web address',
      'Guidance on preparing the website for publication',
      'Advice on secure website setup'
    ],
    terms = 'Personal guidance for a custom web address is included. Registration and third-party platform fees are arranged and paid for separately by the client. Any GST or tax is shown in your order summary and invoice.',
    updated_at = now()
where slug = 'website-hosting';

update public.service_packages
set terms = 'Website publication and web address registration are not included. Delivery time starts when we receive your content. Any GST or tax is shown in your order summary and invoice.',
    updated_at = now()
where slug = 'basic-html';
