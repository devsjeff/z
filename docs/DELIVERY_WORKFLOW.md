# Client website delivery workflow

This workflow keeps the permanent website source in a private company GitHub organization. Vercel is used to show a review preview and, after full payment, the client's live website. The portal records the repository and preview links; it does not execute uploaded archives or deploy customer code itself.

## Project steps

1. A customer accepts the written project total and pays the booking amount (about 30%, rounded to the nearest ₹1,000). A manager can assign the work after the payment provider confirms the booking.
2. A manager creates a private repository under the company GitHub organization from the approved starter repository. The assigned developer receives Write access to that project repository only. The developer works on a branch and opens a pull request.
3. The developer saves the company GitHub repository link and a preview link in the project. A staged project cannot enter internal review without both the repository and preview link.
4. A manager reviews the preview and the pull request, requests changes if needed, or approves the preview. Approval creates the exact remaining-balance request automatically; the manager creates its payment link. The founder receives an informational notification after the link is ready.
5. The client pays the remaining balance. The portal accepts payment only after Razorpay confirms it through a verified webhook or server-to-server reconciliation.
6. After full payment, a manager adds the client's live URL and marks the project delivered. The client sees the approved preview before payment and the live link after handover.
7. If the client asks to own the finished site, a manager arranges an approved repository or Vercel project transfer after full payment. Never ask the client or developer for passwords.

## One-time company setup

- Create a company GitHub organization. Require two-step login for every owner and keep at least two owners: the founder and one trusted backup.
- In organization settings, prevent members from deleting or transferring repositories and from creating public repositories.
- Create and review a starter repository for client websites. Keep the template free of client data, API secrets and production credentials.
- For each client project, the manager creates a private repository in the company organization and gives the assigned developer Write access to only that repository. Do not use a developer's personal repository as the permanent copy.
- Protect the `main` branch: block deletion and force pushes, require pull requests, and require manager approval before merge. Keep the repository private.
- Create the company Vercel Pro team. Give Vercel seats only to the founder and managers who deploy. Developers do not need Vercel access for the workflow described here. Configure GitHub and Vercel access in their own dashboards; the portal does not automate it.
- Confirm how the team's Git author checks work before enabling Git-connected deployment: Vercel may require the commit author for a private repository to belong to the Vercel team. If a developer-authored commit is blocked, have a manager deploy through an authorised workflow; do not share a Vercel password or token with the developer.
- Connect a client's domain in the company Vercel team only after full payment. Transfer ownership only when the client asks and the handover is complete.
- When a developer or manager leaves, remove their GitHub organization/repository access and Vercel seat first, then have the founder deactivate the account in this portal.

## Role responsibilities

- **Sales:** collect requirements, submit the request and keep the client informed. Sales cannot approve payments, change deployment links or access a source archive.
- **Developer:** work only in assigned project repositories; update project progress; add the repository and preview links; respond to review notes. Developers cannot mark the project delivered, set a live URL, approve payments, or delete projects, assets or payment records.
- **Manager:** create project repositories, assign developers, review pull requests and previews, request revisions, approve previews, create final-payment links, then record the live URL and complete delivery after verified full payment.
- **Founder:** owns company accounts, handles refunds and exceptions, and manages staff access. The founder receives information about automatically approved final-payment links; routine final-payment approval no longer waits on the founder.
- **Client:** sees their project progress, approved preview, payment status and live URL after handover. The client portal never receives the GitHub repository URL or source code.

## Source access and review

The portal stores only a private repository URL; it does not store or provide source files. GitHub organization membership and repository permissions determine source-code access. Developers should be granted access only to their assigned project repository. Clients do not receive source access through the portal.

GitHub pull-request reviewers can read the pull-request diff and repository files. Therefore a manager who must approve pull requests will be able to view that project's source in GitHub. If company policy requires managers to have no source-code access, the founder or an approved code-review account must approve GitHub pull requests instead; the manager can still review the rendered preview in this portal. Keep the GitHub approval rule consistent with the company's chosen access policy.

## Current boundaries

- The app stores the company repository URL and preview/live links. A human sets repository membership, branch protection, imports the repository to Vercel and performs deployment in the GitHub and Vercel dashboards.
- A Vercel preview is a demonstration, not proof of final publication. Only a manager can record the live URL after the full project balance is provider-confirmed.
- The project app does not accept a ZIP and run it, and does not request client passwords.
- **Future:** a GitHub API action could create the repository from the approved template and grant the assigned developer access. A Vercel API action could create a preview after a test confirms the private-repository commit-author policy. Until that is verified, a manager deploys through an authorised company account.
