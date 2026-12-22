# Website template sources and licences

The 27 designs in `src/lib/site-templates/catalog/` are **original React/Tailwind implementations** written for this project and rendered by one shared component (`src/components/site-templates/site-renderer.tsx`). **No HTML, CSS, JavaScript, images or fonts were copied** from the repositories below. They were reviewed only for layout ideas, and the ideas used are listed per repository.

## Repositories reviewed (October 2026)

| Repository | Licence (from the repository's `LICENSE` file) | What was reviewed | What was reused |
|---|---|---|---|
| [umairalisadaqat/free-small-business-website-templates](https://github.com/umairalisadaqat/free-small-business-website-templates) | MIT | `gym-fitness`, `restaurant`, `salon-spa` and `local-services` single-file HTML templates. They load Tailwind from a CDN and Google Fonts and use inline SVG; there are no bundled photos. | Ideas only: the bold uppercase gym hero, a weekly class schedule block, plain "honest pricing" cards and a coaches section. Re-implemented from scratch. |
| [dawidolko/Website-Templates](https://github.com/dawidolko/Website-Templates) | MIT (repository-level) | Directory listing and README (170 templates). | Nothing. Many sub-templates appear to derive from third-party themes with their own credits and bundled images whose individual licences are not documented, so none of their code or assets were used. |
| [mmrahmanbappi/100-free-html-templates](https://github.com/mmrahmanbappi/100-free-html-templates) | MIT | Category structure (`health-fitness`, `restaurant`, `local-services`, `education`, `real-estate-travel`, …) and section ideas for clinics, catering, cafés and spa/salon. | Ideas only: grouping sections by business type (menu, timings, enquiry, service areas). Re-implemented from scratch. |

### Next.js template research (real estate, photography, automobile, interior design, events, restaurants, hotels)

Reviewed for the 2026-10 catalog expansion (15 new designs in `catalog/more.ts`). Only layout patterns were taken; every line of code and text was written from scratch for the shared renderer.

| Source | Licence | What was reviewed | What was reused |
|---|---|---|---|
| [jonathanrao99/Restaurant-Template](https://github.com/jonathanrao99/Restaurant-Template) | MIT | Next.js restaurant landing page structure. | Ideas only: bestseller cards and menu category grouping. |
| [GetNextjsTemplates/chef-kitchen-nextjs-landing-page-template](https://github.com/GetNextjsTemplates/chef-kitchen-nextjs-landing-page-template) | MIT | Next.js + Tailwind food landing page. | Ideas only: stat/number rows and "visit us" contact block. |
| [nemo256/hotel](https://github.com/nemo256/hotel) | MIT | Next.js hotel site sections. | Ideas only: room/package cards with amenities. |
| [cvrlnolan/real_estate](https://github.com/cvrlnolan/real_estate) | MIT | Next.js property listing app. | Ideas only: listing cards with price + key specs (used in the real-estate and used-car designs). |
| [NicolasMarqui/Flate](https://github.com/NicolasMarqui/Flate) | MIT | Real-estate landing page. | Ideas only: featured-property hero and "why us" highlights. |
| [dresnite/boxing-website](https://github.com/dresnite/boxing-website) | MIT | Next.js sports/gym site. | Ideas only: bold condensed headings for the garage designs. |
| Product Hunt "20 premium Next.js website templates", Sanity template exchange, Vercel templates (e.g. Finwise), ThemeForest search results | Commercial or mixed | Public listing pages and screenshots only. | Nothing copied. Used to confirm common section patterns (portfolio grids, package tables, process steps). |

Several other repositories found during research had no licence file or bundled photos with unclear rights; they were not used at all.

A repository licence covers the code its authors wrote. It does not automatically grant rights to every font, image or icon a template references. That is why nothing external was copied.

## Assets used by the designs

| Asset | Source | Licence |
|---|---|---|
| Icons | [Lucide](https://lucide.dev) via the `lucide-react` package (already a project dependency) | ISC |
| Fonts | System font stacks only (`Georgia`, `Arial Narrow`, `ui-rounded`, …) plus the app's existing Geist font loaded through `next/font` | Geist: SIL Open Font License 1.1 |
| "Photos" | None. Photo areas are generated CSS gradients with an icon, labelled "Sample photo". The client's real photos replace them on the actual website. | n/a |

No images are hotlinked, no external CDNs are loaded, and no preview websites were scraped.

**Typefaces** (SIL Open Font License, downloaded at build time and self-hosted by `next/font/google`): Fraunces, Instrument Serif, Bodoni Moda, Cormorant Garamond, DM Serif Display, Bricolage Grotesque, Manrope, DM Sans, DM Mono, Space Grotesk, Barlow Condensed, Nunito. A browser downloads a face only when a design on screen uses it.

## Sample content

All business names, people, prices, menus, timings and reviews in the catalog are **fictional** and displayed with "Sample" labels and a "SAMPLE DESIGN" banner. Clinic designs contain no qualifications, treatment claims or reviews. Real details are added only from information the client provides.

## Pages

`src/lib/site-templates/enrich.ts` turns every definition into a multi-page sample: at least 5 pages (basic), 8 (standard) or 10 (premium), with long pages and fictional extra content (figures, process steps, articles, a note). An online order lists only as many pages as the chosen package includes (`pagesWithin`).

## Adding a new design

1. Add a `SiteTemplate` object to the matching file in `src/lib/site-templates/catalog/` with a new, permanent `id`.
2. Reuse the renderer's section kinds and variants, or add a variant to `site-renderer.tsx`.
3. Run `npm test`. The catalog tests check ids, categories, pages, colours, icons, distinct layouts and that demo content contains no real contact details.
4. If you adapt third-party code or assets, check their licences first and add a row to the tables above.
5. When changing an existing design meaningfully, bump its `version`. Projects keep the snapshot of the version they chose.
