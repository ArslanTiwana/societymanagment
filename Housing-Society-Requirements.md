# Housing Society Management System

**Navigation design decision — Option A.** Use the plain sidebar rows shown in the FOECHS society overview reference. Show Overview, Approvals and Complaints first, then a divider and the Society heading. Their badges use live open-case counts, never the mockup's sample numbers. Keep the major rows in this order: Properties, Members, Billing & dues, Accounts & access, Construction, Maintenance, Security, HR & payroll; then a divider, Reports and All modules. Expand a major row to reveal indented text suboptions. Do not draw a surrounding box, border or vertical guide line for expanded groups. Keep only the active destination highlighted. Accounts & access opens its owner, property access, household, employee, role, department, work, request and audit tabs within the same office shell; it must not send the user to a separate navigation system with a Back to overview link. Preserve keyboard access, mobile navigation and the compact sidebar. Add future modules under the appropriate major row. Show major rows even when their modules are pending; clicking an empty row opens All modules so the user can see availability. Only enabled, authorized suboptions are shown. The reference screenshots show layout and hierarchy; their sample counts are illustrative.

## FOECHS pilot · Product requirements and implementation plan

**Version 1.0 · 29 December 2026 · Requirements baseline**

**Scope** · All 40 modules have a defined scope. The register contains 283 decision entries, including superseded decisions retained for traceability. The delivery plan is proposed. This document does not attest to implementation or deployment.

**First working demonstration** · An owner signs in, selects a property and reports a broken streetlight. The correct department receives the ticket. A technician records the repair, a supervisor verifies it and the owner sees the result and can reopen or rate the ticket.

| Where to start | Contents |
|---|---|
| Section 1 | Decisions D01–D283, module workflows, examples and acceptance checks |
| Section 2 | Proposed operating practices |
| Section 3 | Complete 40-module inventory |
| Section 4 | FOECHS reference material and local procedures to confirm |
| Section 5 | Proposed delivery sequence, first build, acceptance tests and setup decisions |
| Section 6 | Revision history |

The goal is to give owners, family members and renters one place to handle everyday services and give the society office the tools to run the whole cooperative. The first use case is the Foreign Office Employees Cooperative Housing Society (FOECHS). This working document records product decisions. FOECHS has not been assumed to have approved the project or its procedures.

## 1. Confirmed direction

| ID | Decision | What it means |
|---|---|---|
| D01 | Start with one cooperative society in the Islamabad–Rawalpindi area. | Use FOECHS as the reference. Plan for 1,000–3,000 properties. This is a planning range, not a verified count of occupied houses. |
| D02 | Serve a partially developed, partially occupied society. | Support vacant plots, ongoing construction and occupied homes at the same time. |
| D03 | Prioritize residents’ daily needs. | Make common tasks easy to reach while covering the society’s administrative, financial and field operations over time. |
| D04 | Keep all 40 modules in the product scope. | Scope is recorded by module. Section 5 proposes a delivery sequence and names the remaining implementation choices. |
| D05 | Make each society an independent tenant. | Launch for the first society. Prepare for other societies and possible commercialization later. |
| D06 | Only the platform super admin controls module availability for each society. | Show users only the relevant features enabled for their society. |
| D07 | The society issues the property owner’s account credentials. | The sole or primary owner can create and manage individual accounts for family members and renters at that property. Each person with an account signs in separately. |
| D08 | Start with a responsive web application and a shared API. | The resident portal, office dashboard and future mobile apps should use the same service rules. |
| D09 | Finalize requirements module by module. | Record decisions, exceptions and remaining questions before moving to screen design and implementation. |
| D10 | The platform has exactly one platform super admin. | This role manages the platform across all societies. See D15 for access to private records. |
| D11 | Only the platform super admin can create a society. | Each new society is set up centrally. |
| D12 | Each society has exactly one society super admin. | This person manages the administrators and their permissions within that society. |
| D13 | Only the platform super admin can enable, disable or pause a module. | A society super admin manages local permissions but cannot change module availability, even temporarily. |
| D14 | Only selected important features within enabled modules are configurable. | Decide which settings to expose when reviewing each module. See D16 for who controls them. |
| D15 | The platform super admin has unrestricted access to private records across all societies. | This covers ownership records, CNICs, financial transactions and resident information. No society approval or time-limited grant is required. |
| D16 | The society super admin independently manages the selected feature settings in enabled modules. | No platform approval is required for those settings. Only the platform super admin can change the availability of an entire module. |
| D17 | Block module deactivation until all pending work in that module for that society is resolved. | The module stays active while any work remains open, even if the platform super admin requests deactivation. |
| D18 | For the platform super admin, record only society creation and configuration changes in the audit log. | This audit log excludes that role’s views, exports, edits and deletions of ordinary society records. See D112–D114 for society work account audit rules. |
| D19 | Launch with the main FOECHS scheme only. | Exclude FOECHS Extension from the initial rollout. Preserve the ability to add it later. Its future representation remains open. |
| D20 | Superseded by D232. The original decision specified a fixed address hierarchy. | Phase → Sector → Block → Street → Property remains an example that a society may choose. |
| D21 | Each society has one central office. | Maintain one office profile for the society. Its departments can have distinct responsibilities within that office. |
| D22 | Limit society branding to its name, logo and theme colors. | All societies share the platform’s layout and components. |
| D23 | Each society maintains its own external public website. | Public website hosting and content management are outside the platform’s scope. Residents and staff still use the platform for society services and notices. |
| D24 | Use one shared platform domain with a separate path for each society. | A path such as `/foechs` identifies the society. The domain name and exact paths remain open. |
| D25 | Use English only for the resident interface. | This applies to the resident web portal and future mobile app for owners, family members and renters. |
| D26 | Use English only for the administration dashboard. | Management and office employees use the English interface. |
| D27 | Use English only for simplified staff interfaces. | This covers security guards, gate operators, technicians and field workers. |
| D28 | The platform super admin appoints the first society super admin. | When setting up a society, the platform super admin creates the account and provides its initial credentials. |
| D29 | Only the platform super admin can replace a society super admin. | The outgoing society super admin cannot transfer the role independently. |
| D30 | Automatically deactivate the outgoing society super admin’s administrative access when the replacement takes effect. | Retain historical records and their original attribution. The incoming person becomes the sole active society super admin. |
| D31 | The society super admin can configure all six operating rule categories listed below without code changes. | Each society manages its own values within enabled modules. |
| D32 | The society super admin decides how each published fee or application requirement change affects pending applications. | For each change, choose whether pending applications keep the rules in force at submission or use the new rules. |
| D33 | Prepare the architecture for future commercial licensing. | Defer subscription plans, license enforcement and commercial billing. Society charges and resident payments remain in scope. |
| D34 | Society administration creates owner accounts manually at any time after registering the owner. | The office can register an owner and their holdings without creating a login. Registration alone does not issue credentials. |
| D35 | Use one owner account per society for all properties where the person is sole or primary owner. | The property switcher lists only those properties for owner access. |
| D36 | Each jointly owned property has one primary owner with full owner controls. | Only the primary owner can manage the family member and renter accounts for that property. D39 supersedes the earlier view-only arrangement. |
| D37 | Society administration manually selects the primary owner from the registered owners of each jointly owned property. | The selection applies to that property alone. |
| D38 | Only society administration can change the primary owner. | When a change takes effect, the previous primary owner loses owner access to this property. Their access to other properties remains unchanged. |
| D39 | Other co-owners receive no co-owner account or view-only access. | Retain their ownership records and shares in the registry. An existing login for another property does not give them access to this one. |
| D40 | When the primary owner changes without a sale, temporarily suspend existing family members’ access to that property. | Restore access for each person the incoming primary owner confirms. Apply D60 and D69 together. Access to other properties remains unchanged. |
| D41 | Preserve existing renter access during a change of primary owner. See D85–D87 for access dates and termination. | Changing the primary owner updates the renter login ID under D78. Access continues without reconfirmation. |
| D42 | When the designated primary owner changes without a sale, automatically continue open property complaints and maintenance requests under the incoming primary owner. | Preserve each original case, its status, history and attribution. Residents do not need to submit it again. |
| D43 | Owners sign in with their membership number and password. | The society path identifies the society. Once signed in, an owner uses the property switcher for the properties covered by D35. |
| D44 | Society administration provides the owner’s initial password. | The owner can change it voluntarily. The first sign-in does not require a password change. |
| D45 | Owners with a registered email address recover forgotten passwords through an email reset link. | Send the link to the email address registered on the owner account. |
| D46 | Each person has one unique membership number within a society, covering all their properties in that society. | Reuse that number when linking an additional property. Ownership roles still determine which properties appear in the owner portal under D35–D39. |
| D47 | An email address is optional when the office creates an owner account. | Owners can sign in without registering an email address. Email password recovery remains unavailable until they register one. |
| D48 | Owners can change their registered email address by verifying the change through their existing email. | Society administration assists with the change if the owner loses access to that email address. |
| D49 | Each society sets its own membership number format and generation rules. | The office can override a generated number manually. The number must remain unique within the society under D46. |
| D50 | Owners who have no registered email add their first address through profile settings and verify it. | Email recovery becomes available after verification. D48 applies to later changes of address. |
| D51 | If an owner forgets their password and has no registered email, society administration verifies their identity and issues a new password. | Recovery restores access to the existing account, membership number and permitted properties. |
| D52 | The sole or primary owner may add anyone they choose to a property’s family accounts. | The person need not be a relative or live at the property. Every person the owner adds is visible to that society’s administration. |
| D53 | There is no fixed minimum age for a family account. | The owner decides individually who receives a login. |
| D54 | Family accounts activate immediately upon creation, without prior approval. | Society administration can review and suspend an account after activation. |
| D55 | Full name is the only personal detail required to create a family account. | The owner can create the account without a phone number, email, identity document, photograph, date of birth or relationship details. |
| D56 | Family members sign in with the owner’s membership number followed by a unique suffix, plus their own password. | For owner number `1025`, example family login IDs are `1025-01` and `1025-02`. These are login IDs only and confer no ownership or cooperative membership. |
| D57 | The system generates an initial password for each family account. | The owner shares that account’s login ID and generated password with the intended person. The owner keeps their own credentials separate. |
| D58 | Family members may change their system-generated password at any time. | A password change is optional at first sign-in. |
| D59 | Any currently linked sole or primary owner or society administration can regenerate a forgotten family account password. | The replacement applies to the single login across all linked properties. The previous password ceases to work. See D92. |
| D60 | Once the incoming primary owner confirms an existing family member, the system automatically updates the login ID on the existing account. | Use the new owner’s membership number and a unique suffix. Keep the same family account and preserve its history. |
| D61 | All family accounts receive the same fixed permissions. | Owners manage accounts, but cannot customize permissions for individual family members. Society module availability still applies. |
| D62 | Family accounts receive the fixed service permissions listed in Round 10, subject to the final scope in D282. | Each active account can use the services available in its society for the properties it can access. |
| D63 | Family accounts have full access to property-related financial information. | This includes financial records for the selected properties. D65 covers payments. |
| D64 | When creating a family account, the owner selects one or more properties they manage. | The same fixed permissions apply to every selected property. The account gains no access to unselected properties. |
| D65 | Family members may independently pay any outstanding bill or charge for a selected property. | No owner approval is required. This applies regardless of who incurred the charge. |
| D66 | Family members may view all household service records within their authorized properties and manage only records they created. | Other household users’ complaints, visitor passes, vehicle registrations, domestic staff records and bookings are read-only. D65 still allows payment of outstanding charges. |
| D67 | An owner can add or remove properties from an existing family account at any time. | The owner controls the assignment of properties they manage. The fixed family permissions remain the same. See D136–D141 for entry permissions and pending services when an owner removes access. |
| D68 | Deactivate the family account when the last assigned property is removed. | Preserve historical records. If another owner still has linked properties, the account remains active for those properties under D93. |
| D69 | A family member retains one login across properties managed by different owners after a primary owner change. | Once the incoming owner confirms the family member, both properties are available from the same account. Preserve its history and avoid creating a second login. |
| D70 | An owner can assign a renter account to a whole property or an individual portion. | Different renters can have separate accounts for different portions of the same property. |
| D71 | The rental start date is the only required agreement detail. | The owner may leave the end date blank and may omit the agreement upload. D73 covers the renter’s personal details. |
| D72 | Renter accounts activate immediately when the owner creates them. | Society administration can review and suspend renter accounts without ending the tenancy. No prior administrative approval is required. |
| D73 | The renter’s full name is the only personal detail required to create the account. | The owner selects the whole property or rented portion and records the rental start date under D70–D71. |
| D74 | Renters sign in with the owner’s membership number followed by a unique renter suffix and their own password. | For owner number `1025`, two separate renter login IDs could be `1025-R01` and `1025-R02`. |
| D75 | The system generates each renter’s initial password. | The owner shares the assigned login ID and generated password with that renter. The owner’s own credentials remain separate. |
| D76 | Renters may change their password at any time. | Changing the initial password at first sign-in is optional. |
| D77 | The current sole or primary property owner or society administration can regenerate a forgotten renter password. | Either can issue a replacement for the existing renter account. The previous password ceases to work. |
| D78 | During an active tenancy, a primary owner change automatically updates the renter login ID to use the incoming owner’s membership number and a unique renter suffix. | Preserve the current password, account history, rental assignment and access. The handover does not require a password reset or new account. |
| D79 | Record only the primary renter for each rental of a whole property or portion. | The tenancy has no separate roster of the renter’s family or other household members. Separate rented portions can each have their own primary renter under D70. |
| D80 | Only the primary renter receives a login for that tenancy. | Renters cannot create family accounts. The owner’s family account process remains separate. |
| D81 | The sole or primary property owner can view all renter activity associated with rentals they manage. | This covers complaints and maintenance requests, registered vehicles, domestic staff, visitor invitations and entry history, facility bookings, utility bills and payment history. This visibility decision grants no additional editing or cancellation permissions. |
| D82 | Renters may independently use the services listed in Round 17, subject to the final scope in D282. | The services must be enabled for the society. Renters can use them without prior approval from the property owner. D134 suspends entry permissions after a confirmed departure during inheritance. |
| D83 | Renters may view only bills and charges specifically assigned to their tenancy or rented portion. | A shared property address alone gives no access to the owner’s charges or another renter’s bills. |
| D84 | Renters may pay only bills specifically assigned to them. | Check the payer assignment separately from visibility. A bill visible for a portion does not by itself authorize that renter to pay it. |
| D85 | Renters receive full renter access immediately upon account creation, even when the rental start date is in the future. | All enabled renter services are available immediately. The billing limits in D83 and D84 still apply. |
| D86 | A recorded rental end date does not automatically deactivate access. | If the end date passes without renewal, the account stays active until the owner manually ends access, subject to any administrative suspension under D72. |
| D87 | Only the current sole or primary owner of the property can end the tenancy in the platform and deactivate its renter access. | This applies to early move-outs, rentals without an end date and rentals past their recorded end date. A society administrator’s suspension leaves the tenancy record open. |
| D88 | When the owner ends a tenancy, automatically cancel all outstanding visitor invitations and gate passes for that tenancy. | Unused passes stop working. Invitations and passes for unrelated occupants remain unchanged. |
| D89 | Automatically revoke vehicle and domestic staff access granted through the outgoing tenancy. | Preserve the registrations and historical records. Keep any independent access granted through other tenancies or properties. |
| D90 | Transfer the unpaid balance of each bill assigned to the departing renter to the property owner when the tenancy ends. | Preserve the renter’s billing and payment history. Transfer only the remaining amount once, keeping the total outstanding unchanged. |
| D91 | Society administration issues initial owner credentials directly from the registered owner’s existing membership record. | The membership ID and personal details are already on file. The administrator creates the credentials without a separate verification or document submission step. This does not change D51 for forgotten passwords. |
| D92 | Any currently linked property owner or society administration can regenerate a family account password. | No other owner’s approval is required. Because one login covers all linked properties, the new password applies across them. A reset leaves property assignments unchanged. See D115–D117 for delivery and sessions. |
| D93 | When an owner removes a family member, withdraw only the access that owner granted for their properties. | Retain access to every other owner’s linked properties. If no properties remain, deactivate the login and preserve its history under D68. |
| D94 | All ordinary society administrator and staff accounts must link to an employee record in the same society. | Use the permanent employee registry under D97. The society super admin is exempt under D98. |
| D95 | The society super admin and administrators with account management permission can create non-administrative staff accounts. | This covers guards, technicians, receptionists and other operational staff. Authority to appoint a society super admin remains with the platform super admin under D28–D29. |
| D96 | An employee who is also a resident uses independent work and resident accounts with separate credentials. | Each account has its own permissions and sign-in. Changes to work access leave the person’s separately authorized resident access unchanged. |
| D97 | Keep a basic employee registry permanently available in every society. | Advanced HR and payroll are optional. Turning off Module 32 leaves employee records, work account links and scheduled deactivation operational. |
| D98 | The society super admin is exempt from mandatory employee record linkage. | The platform super admin can appoint the first society super admin without first creating an employee record. Appointment and replacement follow D28–D30. |
| D99 | Automatically deactivate the employee’s work account on the effective date of resignation, termination or retirement. | Preserve all historical records and the attribution of prior work. Separate resident credentials and access remain unaffected under D96. See D118–D120 for the handover of open work. |
| D100 | Regular administrators and employees sign in to their work accounts using their employee ID and password. | Use the ID from the employee record linked to the work account. Resident credentials remain separate under D96. |
| D101 | The platform super admin assigns the society super admin a username and password. | The society super admin signs in with those credentials even when there is no linked employee record under D98. |
| D102 | The system generates an initial password for each regular administrator or employee. | The authorized administrator shares the generated password with the account holder. |
| D103 | Changing the initial password at first sign-in is optional for all work accounts. | Employees, regular administrators and the society super admin can continue with their initial password or change it voluntarily. |
| D104 | The society super admin resets forgotten passwords for regular administrators. Authorized administrators reset forgotten passwords for employees. | Employee reset authority does not grant permission to reset another administrator’s password. A work password reset leaves separate resident credentials unchanged under D96. |
| D105 | Only the platform super admin can issue a replacement for a forgotten society super admin password. | The society super admin must contact the platform super admin for recovery. This restores access to the existing account without replacing the appointee. |
| D106 | The society super admin creates and customizes roles for regular administrators and employees and can override permissions for an individual work account. | A personal override applies only to the selected account. Other people who share the role keep their existing permissions. |
| D107 | Control individual actions within each authorized module. | Set permissions separately for View, Create, Edit, Delete, Approve, Reject and Export wherever the module supports those actions. |
| D108 | Each permitted action covers all records in the authorized module within the employee’s own society. | Department, sector, block and individual assignments do not limit record access. The action permissions in D107 still apply. This rule leaves resident account restrictions and society boundaries intact. |
| D109 | A regular administrator or employee can hold multiple roles at the same time. | For each module, combine all actions granted by any assigned role. The person uses one work account for those responsibilities. |
| D110 | The society super admin can grant extra actions or remove inherited actions for an individual work account. | Apply personal overrides after combining roles. A personal restriction blocks that action even if several roles grant it. Other accounts and the role definitions stay unchanged. |
| D111 | When the society super admin changes a person’s work permissions, automatically sign that person out and require a fresh login. | End all affected work sessions, whether the change comes from a shared role, a role assignment or an individual override. The next work login uses the updated permissions. Independent resident sessions remain separate under D96. |
| D112 | Limit the society work account audit log to account creation, suspension and permission changes. | Role changes fall under permission changes. Activation, reactivation, password resets, sign-in attempts and sign-outs are outside this log. D18 continues to govern the platform super admin’s own activity. |
| D113 | For a role or permission change, keep only the responsible administrator, affected account, date and time. | Omit previous and new permissions, reasons, IP addresses and device details. The log identifies who changed whose access and when. |
| D114 | Within a society, its super admin and administrators with explicit audit permission can review the work account audit log. | Account management permission alone does not grant audit access. Review is limited to the administrator’s society. The platform super admin’s access under D15 is unchanged. |
| D115 | When a family account spans multiple owners, show the generated replacement password to the linked owner or administrator who requested the reset. | The requester shares it directly with the family member. The account holder needs no email address or phone number for this process. |
| D116 | Send no automatic notification when a family account password is reset. | The family member and linked owners receive no separate reset alert. The requester still sees the replacement password under D115. |
| D117 | On a family account password reset, sign that family account out on every device and require a fresh login. | Existing sessions and the old password stop working. The replacement password opens the same family account with its existing history and property assignments under D59 and D92. |
| D118 | On the effective employment end date under D99, return each unfinished assignment to the unassigned section of the responsible department’s shared queue under D174. | Keep the existing case, progress and history. Use the department responsible for each item. Applications awaiting the departing administrator’s approval follow D119. |
| D119 | Escalate applications awaiting the departing administrator’s approval directly to the society super admin. | Each application stays pending at its current stage for review. It bypasses the general unassigned queue. Earlier decisions and their attribution remain intact. |
| D120 | The society super admin and administrators with explicit reassignment permission can assign returned work and reassign work between employees. | Access to the module or permission to edit a record alone does not authorize reassignment. Reassignment does not grant approval authority. |
| D121 | When the owner ends a tenancy under D87, automatically close the departing renter’s open property complaints and maintenance requests for that tenancy. | Do not transfer them to the owner. Closing a case because of move-out does not establish that a repair was completed. Other occupants’ cases remain unchanged. |
| D122 | Automatically cancel all upcoming personal home service appointments the departing renter booked for that tenancy. | This includes scheduled electrician, plumbing and cleaning visits. The rule applies to future appointments and leaves completed visits intact. |
| D123 | Automatically cancel the departing renter’s future facility reservations linked to the ended tenancy, including confirmed bookings. | Apply the relevant refund policy to paid bookings. Refund eligibility and amounts depend on that policy. |
| D124 | When society administration completes the sale of an owner’s last property in the society, automatically deactivate the seller’s owner account and preserve all historical records. | Remove the sold property from the seller’s owner access. Access to any other properties the seller still manages under D35 continues. |
| D125 | On completion of a full sale, immediately remove the seller’s family members’ access to the sold property. | Keep every other property assignment. If none remain, deactivate the family login and preserve history under D68. The temporary suspension in D40 applies to a primary owner change without a sale. |
| D126 | For a renter who stays after a completed sale, automatically transfer the active tenancy to the incoming owner and update the renter’s login ID. | Apply D78 using the incoming owner’s membership number and a unique renter suffix. Preserve the renter’s password, history, rental assignment and access. The sale does not trigger the move-out rules in D88–D90 or D121–D123. |
| D127 | When society administration officially records an owner’s death, automatically deactivate that owner’s login. | End access under the deceased owner’s credentials. Preserve the ownership record and all historical records. Recording the death does not transfer ownership. |
| D128 | While inheritance is pending for a sole owner’s property, keep existing active family accounts and their current permissions. | Family members retain access to their assigned properties, everyday services, financial information and payments. They gain no owner controls. |
| D129 | While the inheritance transfer is pending, active renters retain their existing login IDs and access. | The owner’s death alone does not end a tenancy, change a renter’s login ID or trigger move-out actions. The renter’s existing limits on bills and payments continue under D83–D84. |
| D130 | If a renter physically moves out while a sole owner’s inheritance transfer is pending, keep the tenancy record open until the transfer is complete. | No temporary authority to end the tenancy passes to administrators or family members. Departure alone leaves the login active under D133. The incoming owner can end the tenancy under D87 after transfer. |
| D131 | At completion of the inheritance transfer, suspend each existing family member’s access to the inherited property until the incoming sole or designated primary owner confirms that person. | Keep all other property assignments active. On individual confirmation, restore access and apply D60 and D69 to the existing login and history. |
| D132 | At completion of the inheritance transfer, automatically move active tenancies to the new sole or designated primary owner and update renter login IDs. | Use the new owner’s membership number and a unique renter suffix under D78. Preserve passwords, account history and rental assignments. Continuing renters keep access without reconfirmation. |
| D133 | When a renter moves out while inheritance is pending, keep the renter’s login active until the incoming owner ends the tenancy. | Confirming departure alone does not suspend the login. Completing the inheritance transfer does not automatically close the open tenancy. Existing independent account suspensions under D72 still apply. |
| D134 | As soon as society administration confirms departure, suspend all entry permissions linked to that tenancy, including visitor passes, vehicle access and domestic staff access. | Keep entry suspended through the ownership transfer. Neither a new invitation nor a new registration can grant entry through the vacated tenancy. Preserve independent permissions under other tenancies or properties. |
| D135 | Show the incoming owner a “Pending closure” status for the vacated tenancy without sending a notification. | The owner can see which tenancy still needs to be ended. Formal termination under D87 ends the renter’s access and triggers the remaining move-out actions. |
| D136 | When an owner removes a family member’s access to a property, automatically cancel all outstanding visitor invitations and gate passes that member created for that property. | Cancelled passes can no longer authorize entry. Other household members’ invitations and the removed member’s passes for properties they still access remain unchanged. |
| D137 | During removal, the owner chooses separately for each vehicle the family member registered at the affected property whether to retain or revoke its entry permission. | Retained vehicles keep their existing permission at that property. Revocation ends only the permission linked to that registration. |
| D138 | During removal, the owner chooses separately for each domestic worker the family member registered at the affected property whether to retain or revoke their entry permission. | Retained workers keep their existing permission at that property. Revocation leaves independent authorizations at other properties intact. |
| D139 | When an owner removes a family member’s access to a property, automatically close all open complaints and maintenance requests that member submitted for that property. | Preserve the case history. Closure because of access removal does not certify that a repair was completed. Cases submitted by other people remain unchanged. |
| D140 | Automatically cancel every upcoming personal home service appointment that the removed family member booked for that property. | Include scheduled visits such as electrical, plumbing and cleaning appointments. Preserve the history of completed visits. |
| D141 | Automatically cancel all future facility bookings the removed family member made through that property, including confirmed reservations. | Apply the relevant refund policy to each paid booking. Cancellation alone does not determine the refund amount. |
| D142 | The society super admin selects the initial departments at onboarding under D191–D194. They can rename, add or customize departments and archive them under D185–D190. | Each society maintains its own structure within the central office under D21. Local changes leave other societies and the starting template unchanged. |
| D143 | Each department may have one level of subdepartments. | A department can operate on its own or have several subdepartments. A subdepartment cannot have another level below it. |
| D144 | Each employee has one primary department and can have multiple additional departments in the same society. | Keep a single employee record across assignments. Apply the role and permission rules in D106–D111 and the work handover rules in D118–D120. |
| D145 | A head of department (HOD) is optional. | A society can create a department with the position vacant and appoint its head later. |
| D146 | A subdepartment may have a supervisor who reports to the head of its parent department. | A subdepartment can exist without a supervisor. When one person holds both posts, follow D154 for reporting. |
| D147 | An employee’s primary department head is their main reporting officer. | Each additional department head supervises the employee’s work for that department. Additional assignments leave the main reporting line unchanged. |
| D148 | Only the society super admin can appoint, replace or remove a head of department. | Other administrators and department heads cannot make these changes, even for their own departments. |
| D149 | The society super admin or the HOD of the parent department can appoint or replace a subdepartment supervisor. | An HOD can appoint another employee within their own department. D155 reserves appointment of the HOD to that supervisor post for the society super admin, who can also act when the HOD post is vacant. |
| D150 | When a department has no appointed HOD, the society super admin automatically covers its reporting and supervisory responsibilities. | Coverage starts whenever the position is vacant and ends when an HOD takes office. It follows the department’s primary and additional reporting responsibilities under D147. |
| D151 | Any employee registered in the society with an active work account is eligible for appointment as an HOD or subdepartment supervisor. | Eligibility does not require an administrator account or prior assignment to the department. Appointment authority follows D148–D149. |
| D152 | One employee may head several departments at the same time, with no fixed limit. | Keep the appointments on the same employee record. The employee still has one primary department under D144. |
| D153 | An HOD may also serve as a subdepartment supervisor, including in a department they head. | Record both appointments. Apply D154–D156 to reporting, appointment authority and approvals. |
| D154 | Every HOD reports directly to the society super admin for their departmental responsibilities. | This applies to each department they head. When the same employee supervises a unit in a department they head, the reporting line goes to the society super admin without a self-reporting step. |
| D155 | Only the society super admin may appoint an HOD to supervise a subdepartment within that HOD’s own department. | The HOD cannot appoint themselves, including by replacing an existing supervisor. D149 still allows the HOD to appoint another eligible employee. |
| D156 | A single approval satisfies both supervisor and HOD steps when the same employee holds both relevant posts and has both approval permissions for the request. | Check both permissions at the time of approval. If either is missing, the combined approval is unavailable. Any other required approval levels still apply. |
| D157 | When the designated approver lacks permission for a required step, automatically escalate that step to the society super admin. | The step remains pending for a decision. Preserve completed steps and any other required approvals. |
| D158 | If a subdepartment has no appointed supervisor, automatically route the required supervisor approval to the parent department’s HOD if authorized. | If the HOD lacks that permission, escalate to the society super admin under D157. If the HOD post is also vacant, D150 places coverage with the society super admin. |
| D159 | Employees, administrators and HODs may approve their own requests whenever they have the required permissions. | The submitter must still approve explicitly. Apply the configured approval levels, financial limits and individual permission overrides. D155 continues to prohibit self-appointment. |
| D160 | When a serving HOD is temporarily absent, the society super admin appoints an acting HOD for a specified period. | Record the department, start date and planned end date. The original appointment remains in place. Apply D168 if the absence continues beyond the planned end date. |
| D161 | When a subdepartment supervisor is temporarily absent and the parent HOD is present, the HOD automatically assumes the supervisor’s responsibilities. | No separate appointment is required. If both officers are absent, D164 applies. |
| D162 | Route all pending approvals for the covered position at the start of the absence and all new approvals for that position during coverage to the temporary replacement. | Preserve the current workflow stage and prior decisions. Check authority for each required step. D157 applies when the replacement lacks permission. |
| D163 | The acting HOD automatically inherits all permissions of the absent HOD throughout the appointment, including any automatic extension. | The acting HOD uses their own work account. Temporary grants end at handover. Permissions held independently remain in place. |
| D164 | When the regular HOD and a subdepartment supervisor are absent at the same time, the society super admin directly covers the supervisor’s responsibilities. | During the overlap, route the supervisor’s pending and incoming approvals to the society super admin. The acting HOD continues to cover the HOD’s responsibilities. |
| D165 | When temporary cover ends and the original officer returns, automatically return all unfinished approvals for that position to the original officer. | Keep each request at its current approval step. Preserve completed decisions and the identity of the person who made them. Apply the handover separately to each returning officer. |
| D166 | Automatically synchronize all changes to the absent HOD’s permissions with the acting HOD’s inherited permissions throughout coverage. | Apply both additions and removals. Preserve permissions held independently and apply the individual overrides and session rules in D110–D111. |
| D167 | The acting HOD automatically inherits the permanent HOD’s financial approval limit for the covered role. | Use that limit for HOD decisions throughout coverage. Do not add the acting employee’s personal limit to it. Other required workflow steps still apply. |
| D168 | If the permanent HOD is still absent at the planned end date, automatically extend the acting appointment until the HOD returns. | Continue inherited permissions, the HOD financial limit and responsibility for pending and incoming approvals without interruption. On confirmed return under D169, end the temporary authority and hand back unfinished approvals under D165. Notify the three recipients in D171 when coverage extends. |
| D169 | The permanent HOD confirms their own return by selecting “Return to duty” in their work portal. | This action triggers the handover under D165 and D168 without another person’s approval. Attendance and sign-in do not trigger a return. The action works independently of Module 32. |
| D170 | The permanent HOD retains full work access alongside the acting HOD during temporary absence. | Leave alone does not restrict the permanent HOD’s existing permissions. Pending and new approvals still route to the acting HOD under D162. Either authorized officer can decide under D172. Acting on an approval does not end coverage. |
| D171 | When an acting appointment automatically extends beyond its planned end date, notify the society super admin, the permanent HOD and the acting HOD. | The extension under D168 triggers the notification. If the HOD returns on time and no extension occurs, there is no extension notice. |
| D172 | Either the permanent HOD or the acting HOD may decide a shared pending approval. The first valid decision closes that step. | Check the officer’s current authority, applicable limits and the pending status at submission. Accept only one decision for that step, preserve its author and prevent a later response from overwriting it or advancing the workflow twice. |
| D173 | Automatically route incoming applications, complaints and service requests to the responsible department using the society’s configured categories and rules. | Determine the responsible department before applying its employee assignment method. |
| D174 | Each department has one shared work queue with filters for its subdepartments. | Filtering shows the same work items and their current status. It creates no separate subdepartment queue or duplicate case. The filters do not change access permissions under D108. |
| D175 | Configure the assignment method for newly received work separately for each department. | Support manual assignment, employee self-assignment and automatic distribution. Assignment of new work is separate from the rules for returned work and reassignment under D118–D120. |
| D176 | The society super admin and the respective department heads can configure request categories and automatic routing rules. | The society super admin can manage these settings across the society. Each HOD can manage them for the departments they head. |
| D177 | If no routing rule matches an incoming request, send it to the society’s configured default department. | The item enters that department’s shared queue and follows its assignment method. D192 covers initial routing. Each society can change its default. D190 also routes new requests here when their intended department is being archived. |
| D178 | Each department using automatic distribution can choose round-robin or lowest active workload. | Round-robin gives eligible employees turns in rotation. Lowest active workload uses D182–D184 to compare eligible employees. The choice of method is independent for each department. |
| D179 | For automatic assignment, match the responsible department, applicable subdepartment and configured work categories or specializations. | Consider employees assigned to the department under D144. Apply the subdepartment criterion when relevant. Run the distribution method in D178 only among eligible, available employees. |
| D180 | Exclude employees with inactive work accounts and those known to be on approved leave or off duty at assignment time. | Check work account status independently of HR. Use available leave and shift records. Missing shift or leave data alone does not establish unavailability. |
| D181 | If the responsible department has no eligible employee available, leave the request unassigned in its shared queue and notify the HOD. | Keep the original reference and subdepartment. An HOD notification does not assign the request to the HOD. D177 applies only when no routing rule matched. |
| D182 | For lowest-workload assignment, count each eligible employee’s active tasks across all their assigned departments within the same society. | Include the primary department and all additional departments. Count each task once even if it appears in multiple queue views. |
| D183 | Society administration configures which task statuses count toward active workload. | Include only tasks whose current status is selected. Use the same criteria for everyone in an assignment comparison. |
| D184 | When several eligible and available employees share the lowest workload, select randomly among those tied for the minimum. | A sole minimum receives the item directly. Higher workloads and unavailable employees are excluded from the draw. Departments using round-robin keep their rotation. |
| D185 | Archive a department when it is removed and preserve all historical records. | The archived department leaves the active list. Past employee assignments, decisions, completed work and their original attribution remain linked to the department. |
| D186 | Before archiving a department, administration must select a replacement primary department for each employee whose primary assignment is affected. | Each employee must have one active primary department in the same society under D144. Block archival if even one affected employee lacks a replacement. |
| D187 | Require all pending work belonging to the department to be resolved before archival. | Include unassigned items, open applications, complaints, tasks and pending approvals across the shared queue and its subdepartment filters. Archival itself cannot close or transfer pending work to bypass this rule. |
| D188 | When a department is archived, automatically remove it from employees’ additional department assignments. | Preserve each employee’s primary department, all other assignments and historical records. D186 applies when the archived department is the employee’s primary department. |
| D189 | Administration chooses separately for each subdepartment whether to archive it or move it under another active department in the same society. | Preserve the one-level structure under D143 and historical records under D185. Moving a subdepartment cannot bypass the requirement to resolve existing work under D187. |
| D190 | When preparing a department for archival, automatically redirect new requests that would have gone there to the society’s active default department. | If the retiring department is the default, require a different active default before redirection begins. Other routes remain unchanged. Existing work stays with the retiring department until resolved. |
| D191 | At onboarding, the society super admin chooses which of the 14 department templates to use. If none are selected, automatically create exactly one department named General. | General can be renamed. For any nonempty selection, include General Administration under D194. The society can add more departments later under D142. |
| D192 | When one or more department templates are selected, General Administration receives unmatched requests initially. With no selections, General receives them. | Keep the default linked to the department when it is renamed. D177 and D190 govern later changes and archival. |
| D193 | Offer optional subdepartment templates for administration to select during onboarding. | Only selected units are created under their parent departments. A society can operate without any subdepartments and add them later within the one-level limit in D143. |
| D194 | Whenever the society super admin selects one or more department templates, include General Administration exactly once at onboarding. | Add it automatically if omitted. If already selected, use the selected department. Create General only for the empty selection under D191. |
| D195 | Give the society super admin a balanced overview of the whole society. | Include society statistics, pending work, finances and alerts from the society’s enabled modules. See D203–D229 for metrics and actions. |
| D196 | Automatically simplify the administration dashboard when the society has only one active department. | Hide unnecessary department controls and comparisons while retaining relevant information and work. Base the layout on the number of active departments, independent of their names. |
| D197 | Generate dashboards automatically for administrators, department heads and operational employees according to their responsibilities and effective permissions. | Use enabled society modules, work roles and individual overrides. Show only the information and actions authorized for the current work account. Apply the single-department simplification under D196. |
| D198 | Combine all authorized responsibilities for an employee with multiple roles on one dashboard. | No role switch is required. When roles overlap, show shared widgets once and count the same work item once in a combined total. |
| D199 | Each user can rearrange, hide and restore authorized dashboard widgets. | Personal layout choices apply to that user alone. A hidden widget remains available to restore while authorized. Losing permission removes the affected information and actions from the dashboard and restore options. |
| D200 | Save each user’s dashboard preferences against their work account and synchronize them across devices. | Preserve the chosen widget order and visibility. Adapt the layout automatically to the available screen size, keeping other accounts’ preferences separate. |
| D201 | When a new role or additional permission makes a widget available for the first time, automatically append it below the user’s existing widgets. | Preserve the current order and hidden choices. A widget shared by multiple roles appears only once under D198. |
| D202 | Display authorized critical alerts in a separate, prominent dashboard banner, even when the alerts widget is hidden. | The banner is independent of widget order and visibility. Apply the current account’s permissions and society scope under D197. |
| D203 | Make all ten groups of property statistics listed in Module 04, Round 4 available on the society super admin dashboard. | Cover the property register, construction, occupancy, commercial use, rentals, possession and development. See D206–D208 for occupancy and progress measures. |
| D204 | Make all nine ownership, account, tenancy and employee statistics listed in Round 4 available on the society super admin dashboard. | Keep the underlying units distinct. A person, a property, a login and a rental agreement are different records. |
| D205 | Show property-level and portion-level occupancy separately for homes divided into independently occupied portions. | Count each house once in the property view. Show its independently recorded portions in the portion view. Never add the parent house to its own portion count. |
| D206 | Calculate overall residential occupancy as occupied houses divided by all registered residential properties, multiplied by 100. | Include vacant residential plots and properties under construction in the denominator. Exclude commercial properties from this residential measure. |
| D207 | Count a house as occupied when at least one portion is occupied. | Show a separate partial occupancy indicator when some portions remain vacant. Include each partially occupied house once within the occupied total. |
| D208 | Report infrastructure development and property construction progress separately. | Show each measure with its own label and percentage. D209–D211 define the two calculations. |
| D209 | Calculate infrastructure development as a weighted average of category completion percentages. | Each society has its own weights. See D212 for permissions, D215–D216 for validation and missing data, and Round 6 for a worked example. |
| D210 | Include the nine infrastructure categories selected in Module 04, Round 6. | Water supply is outside this calculation. Its service module remains in the inventory. |
| D211 | Calculate property construction progress as completed properties divided by all registered buildable properties, multiplied by 100. | Count each buildable property once under D217. Vacant buildable plots and unfinished buildings stay in the denominator. Completed properties count even when unoccupied. |
| D212 | Only the Society Super Admin can configure infrastructure category weights for their society. | Permission to update progress does not grant permission to change weights. |
| D213 | Select manual updates or automatic calculation independently for each infrastructure category. | Categories using different methods can contribute to the same weighted average. Use one completion percentage per category. |
| D214 | Count a registered buildable property as completed when an authorized administrator confirms completion or a completion certificate is issued. | Either event is sufficient. If both occur, count the property once. Occupancy alone does not confirm construction completion. |
| D215 | Require infrastructure category weights to total exactly 100%. Allow individual categories to have zero weight. | Validate the full set of nine configured weights independently of which categories have reported progress. |
| D216 | If a category with positive weight has no progress data, show the available result with an incomplete data warning. | Exclude missing categories from both parts of the weighted average. Include a reported 0% as a valid reading. |
| D217 | For construction statistics, treat every registered property as buildable except roads, parks and designated public spaces. | Exclude those properties from both counts in D211. Keep the residential occupancy calculation under D206 separate. |
| D218 | Make all ten billing and recovery indicators in Module 04, Round 9 available on the Society Super Admin dashboard. | Cover bills, collections, unpaid balances, arrears, affected properties, comparisons, category breakdowns, verifications and recovery cases. |
| D219 | Make all ten accounting and financial indicators in Module 04, Round 9 available on the Society Super Admin dashboard. | Cover income, spending, surplus or deficit, cash, bank balances, vendor liabilities, budgets, approvals, trends and departmental spending. |
| D220 | Default financial activity to the current calendar month and provide selectable date filters. | Apply the period to activity such as bills issued and payments received. Use the selected period’s closing date for historical balances under D223. |
| D221 | Display both current billing recovery and total collections relative to billing. | Use the amount billed during the selected period as the denominator for both rates. Include recovery of earlier bills in the second numerator only. |
| D222 | Count only verified payments in collection totals and percentages. | Display the amount awaiting verification separately. Do not include it in either collection rate or the verified total. |
| D223 | Show historical balances as of the selected period’s end date. | Apply the same cutoff to outstanding dues, cash in hand, bank account balances and amounts owed to vendors. Include amounts carried forward from before the period. |
| D224 | Once a payment is verified, attribute it to its actual payment date. | Update affected historical figures, including collection totals, both rates where applicable and outstanding dues. Count each payment once. |
| D225 | Compare current month collections with the equivalent elapsed days of the previous month. | On 15 December, compare 1–15 December with 1–15 November using verified payments dated within each interval. |
| D226 | Provide all ten outstanding dues breakdowns listed in Module 04, Round 11. | Apply the same reporting cutoff across views. Group or rank the same unpaid amounts without duplicating the society total. |
| D227 | Make all ten application and approval queues in Round 12 available to the Society Super Admin. | Include pending applications across all enabled modules. Use the underlying departmental queues and count each case once in a combined total. |
| D228 | Include all ten complaint and maintenance indicators listed in Round 12. | Cover demand, assignment, overdue work, resolution, recurring issues and staff performance. |
| D229 | Selecting a dashboard statistic opens the relevant module with matching filters and actionable records. | Preserve the society, date, status and other applicable filters. Enforce the current account’s permissions for every action. |
| D230 | Maintain complete original land records for each society. | Include Mouza, Khasra, Khewat, acquisition, ownership, disputes and supporting documents. |
| D231 | Support both an interactive map and uploaded official master plans. | Use selectable boundaries, property details and status colours on the interactive map. Preserve the uploaded plan for reference. |
| D232 | Each society configures its own geographical hierarchy. This replaces D20. | Apply that society’s levels and their order to addresses, maps, property searches, reports and dashboard filters. |
| D233 | Register a parent building with individually owned or rented flats, shops, offices and portions. | Identify each unit separately, link it to its building and support separate billing. Ownership, tenancy and billing permissions apply to the relevant unit. |
| D234 | Support both property subdivision and amalgamation with complete history. | Link each original property to its successors and each resulting property back to its predecessors. Retain the original records. |
| D235 | Support manual entry and bulk Excel import of property records. | Validate records and detect duplicates within the society, including duplicates in the same import and matches to existing records. |
| D236 | Register individuals, joint owners, companies and organizations as property owners. | Record the authorized representatives of companies and organizations separately from the entity that owns the property. Preserve co-owner shares and the primary owner rules in D36–D39. |
| D237 | Issue a membership number upon formal membership approval, independently of property ownership. | An approved member can have no properties. Reuse the society membership number under D46 and D49 when linking later holdings. Owner login issuance remains separate under D34 and D91. |
| D238 | Identify existing owners and detect duplicates using CNIC, NICOP, passport or organization registration number. | Check applicable identifiers within the current society before creating new records. Distinguish a representative’s personal identity from the organization’s registration. |
| D239 | Allow a property file to exist and transfer before a plot number is allocated. | Preserve complete ownership and payment history across every transfer and subsequent allotment. |
| D240 | Support manual plot allotment and recording results from externally conducted ballots only. | Staff can enter an allotment or import external results. The platform does not conduct the ballot or select winners. |
| D241 | Provide configurable booking payment plan templates that can be customized per booking. | Support down payments, installment schedules and late charges. Keep individual changes specific to their booking. |
| D242 | Support the full possession workflow from owner application through issuance of a possession letter. | Track approvals, financial clearance, the demarcation appointment, physical handover and the letter as distinct steps. |
| D243 | Configure possession clearance requirements independently for each society. | Check the applicable conditions before granting possession. Use D31–D32 for operating rules and changes affecting pending cases. |
| D244 | Automatically calculate proposed charges for excess area and refunds for shortfalls using configured rates. | Compare the allotted and physically measured areas. Require approval before posting either adjustment. |
| D245 | Process sales, gifts, partial ownership transfers and property file transfers through a complete workflow. | Track the application, document verification, No Dues Certificate (NDC), fees, appointments, approvals and transfer letter. |
| D246 | Administration records every verified heir and their respective share from the submitted succession documents. | Route the inheritance case for approval before completing the ownership change. Apply the existing inheritance access rules in D127–D135. |
| D247 | On completion of a property sale, transfer pending property-related applications to the buyer and cancel the seller’s future personal bookings associated with that property. | Apply the applicable refund policy to each cancellation. Preserve unrelated properties, other users’ bookings and continuing tenancies. |
| D248 | Provide five built-in certificate types and configurable custom types. | Include No Dues Certificates (NDC), No Objection Certificates (NOC), ownership, residence and possession certificates. |
| D249 | Accept applications online and at the society office. | Allow each society to configure required documents, fees, departmental clearances, validity periods and approval workflows by certificate type. |
| D250 | Issue downloadable PDF certificates with unique reference numbers, QR codes and online authenticity verification. | Support revocation and reflect it in online verification, including checks of previously downloaded copies. |
| D251 | Process building plan approval and construction permission online. | Accept applications, drawings and supporting documents. Track scrutiny, revisions, fees, security deposits and approval letters. |
| D252 | Configure construction stages and schedule site inspections. | Link photographs and inspector reports to the relevant stages. Support completion certificates and apply the dashboard rule in D214. |
| D253 | Manage building violations and unauthorized construction through resolution. | Record photographic evidence, issue notices, apply configurable fines, track stop-work orders and appeals, and record the outcome. |
| D254 | Allow a sole or primary owner to record household residents and emergency contacts without creating login accounts. | A household record is optional and grants no login or service permissions. The primary renter remains the only person recorded for each tenancy under D79. |
| D255 | Owners maintain actual occupancy for properties and individual portions. Society administration can verify or correct it. | Use physical occupancy for D205–D207. Account activation, tenancy dates and occupancy are independent. |
| D256 | Manage tenancies and society-related charges only. | Exclude private rent payment tracking, rent invoices, rent collection and rent reminders between owners and renters. Keep society billing rules under D83–D84 and D90. |
| D257 | Residents submit vehicle details and documents for administrative approval. | After approval, administration issues a vehicle sticker, QR pass or RFID tag for gate access. |
| D258 | Make parking management optional within the vehicles module. | Support designated spaces, allocations, visitor parking, fees and violations. Vehicle registration remains available when parking management is off. |
| D259 | Residents sponsor domestic workers using a CNIC and photograph. Administration verifies workers, with optional police verification. | Issue access cards, enforce permitted timings and retain entry and exit history. Respect each independent sponsorship. |
| D260 | Support advance invitations, QR and one-time password (OTP) passes, walk-in visitors, deliveries and recurring visits. | Require resident approval before admitting a walk-in visitor. Record gate entries and exits. Apply existing access restrictions and cancellations. |
| D261 | Manage guard shifts, gate assignments, patrol checkpoints and security incidents. | Record evidence, restrictions on people and vehicles, investigations and outcomes. |
| D262 | Limit the resident emergency service to a telephone directory and direct calling. | Selecting a number opens the device’s calling function. This replaces earlier references to SOS services for family and renter accounts. |
| D263 | Generate bills automatically for configurable recurring and one-time charges. | Apply rules based on property size, category, occupancy and location, with individual exceptions. |
| D264 | Launch with cash, cheque, external bank transfers and external digital wallet transfers. | Authorized staff verify payments manually. Direct online payment gateway integration is outside the initial release. |
| D265 | Bill society-operated utilities at fixed charges only. | Use the billing rules in D263. No meter readings, usage calculations or consumption slabs are required. |
| D266 | Manage outstanding dues through automatic reminders, configurable late charges, recovery notices, installment agreements and recovery cases. | Require approval for penalty waivers. Track recovery progress against the underlying outstanding balance. |
| D267 | Provide complete double-entry accounting for each society. | Include a chart of accounts, ledgers, vouchers, income and expenses, bank reconciliation, financial statements and financial year closing. |
| D268 | Support annual and departmental budgets, project allocations, expenditure approvals and budget revisions. | Compare actual spending against budget by society, department and project. |
| D269 | Manage complaints and service requests as tickets with categories, photos, location and priority. | Route tickets automatically, track deadlines, escalate delays, provide updates and support reopening and satisfaction ratings. |
| D270 | Provide technicians and field teams with a dedicated mobile-friendly work order dashboard. | Schedule work, assign teams, record materials and costs, attach before and after photos and obtain supervisor verification. |
| D271 | Maintain a complete register of infrastructure and assets with map locations and QR identification. | Record purchase details, warranties, maintenance schedules, repairs, costs and disposal. |
| D272 | Manage garbage collection routes and schedules, vehicle and staff assignments, street cleaning and sewerage maintenance. | Track missed pickups and resident complaints alongside the relevant service records. |
| D273 | Manage water supply schedules by area, tube wells, pumps, tanker requests and dispatch. | Handle leakage complaints, maintenance and outage notifications. Fixed utility charges under D265 remain unchanged. |
| D274 | Maintain a facility register for parks, playgrounds, greenbelts and shared spaces. | Record locations, operating hours, gardening schedules, maintenance, staff assignments, inspections and resident issue reports. |
| D275 | Provide full HR and payroll when the optional module is enabled. | Cover recruitment, employee profiles, attendance, shifts, leave, salaries, allowances, deductions, overtime, advances, payslips, disciplinary records and final settlements. |
| D276 | Limit procurement to vendor management, purchase orders and inventory tracking. | Keep the existing expenditure approval and accounting functions in Modules 25 and 24. Contractor bills and retention belong to Module 34. |
| D277 | Manage development projects from contractor and budget setup to completion. | Track bills of quantities, milestones, progress photographs, inspections, measurement books, contractor bills, retention money and completion certificates. |
| D278 | Limit society fleet management to vehicle and machinery records, assignments, fuel and maintenance. | Keep society vehicles distinct from resident vehicle registrations and parking under D257–D258. |
| D279 | Maintain managing committees, office bearers, terms, meetings, annual general meetings (AGMs), agendas, minutes and resolutions. | Keep voter lists, nominations and results from externally conducted elections. Voting takes place outside the platform. |
| D280 | Limit legal affairs to case tracking and a digital document archive. | Track case progress and keep related documents together. A separate regulatory compliance workflow is outside the confirmed scope. |
| D281 | Launch with in-app notifications and browser push. Add mobile push with the future mobile app. | Use these channels for the workflow notices already agreed. Keep account email verification and recovery separate from general notifications. |
| D282 | Include eight resident services in Module 39. | Property sale and rental listings, suggestions and feedback, lost and found, community polls and surveys, home services, facility bookings, community events and invitations, and announcements and a newsfeed. |
| D283 | Provide reports across modules, advanced filters, Excel and PDF exports, bulk imports, automated backups and restoration. | Retain the audit scope and review permissions in D18 and D112–D114. Respect the current society, module availability and action permissions. |

The language decisions in D25–D27 cover interface text. Language rules for user submissions, uploaded documents and the content of society notices remain open.

### Module 01 · Finalized configuration

| Scope | Confirmed responsibility |
|---|---|
| Platform | The sole platform super admin creates societies, appoints and replaces society super admins, and controls module availability. Pending work blocks deactivation. D10–D18 and D28–D30 define access and audit scope. |
| Society | One society super admin manages local administrators, their permissions, selected features and the six operating rule categories below. |
| Pilot | Start with the main FOECHS scheme and one central office. Configure the pilot’s address levels under D232. Keep FOECHS Extension for a later rollout. |
| Interfaces | Use English across resident, office and field interfaces. Each society has a path on the shared domain, its own name, logo and colors, and an independent public website. |

#### Operating rules the society super admin can change

| Category | Configurable items |
|---|---|
| Office calendar | Office timings, working days and holidays |
| Charges and deadlines | Fees, charges, fines and payment deadlines |
| Applications | Application requirements and mandatory documents |
| Approvals | Approval levels and financial approval limits |
| Complaints | Resolution deadlines and escalation rules |
| Property classification | Property categories, sizes and classifications within the society’s configured address hierarchy |

**Example of D32.** A possession request is pending when the society publishes a fee increase. The society super admin can preserve the earlier fee for pending requests. If a later change adds a mandatory document, the same administrator can choose to apply that requirement to pending requests. Each publication has its own decision.

#### Acceptance checks for Module 01

| Scenario | Expected result |
|---|---|
| A society super admin changes an available feature setting and then tries to disable the entire module. | The feature change succeeds within that society. Only the platform super admin can disable the module. |
| The platform super admin tries to deactivate a module with one unfinished case. | Deactivation is blocked while that case remains open. |
| The platform super admin replaces a society super admin. | The outgoing administrator loses administrative access automatically. Earlier actions retain their original attribution. |
| A society super admin updates each of the six categories. | Staff can use the new configuration in the relevant modules without a code change. Other societies retain their own settings. |
| Two consecutive changes use different choices for pending cases. | Each change follows its own publication choice. The second choice does not override the first. |

Configure fee amounts, approval steps, document lists and complaint targets for the pilot using the society’s operating rules.

### Module 02 · Finalized account and access rules

The 36 rounds cover 108 decisions, D34–D141. Use this summary to locate the applicable rules and the scenarios that follow to check a proposed workflow.

| Account | Sign-in and scope | Key decisions |
|---|---|---|
| Sole or primary owner | Administration issues a membership number and password. One login covers all properties the person manages in the society. Other co-owners remain on the register without owner access. | D34–D51, D91 |
| Family member | One login with a family suffix can span selected properties under different owners. The member can see household records, manage their own records, and view and pay property charges. | D52–D69, D92–D93, D115–D117 |
| Primary renter | A renter ID covers a whole property or one portion. Only charges assigned to that tenancy are visible and payable. The owner can see all activity for the rental. | D70–D90, D121–D123 |
| Regular administrator or employee | The work login uses an employee ID and password. Roles combine, personal overrides take precedence, and a permissions change requires a fresh work login. A separate resident login keeps its own access. | D94–D114, D118–D120 |
| Society super admin | The platform super admin assigns credentials. An employee link is optional. The society super admin controls work roles and receives approvals left pending by departing administrators. | D98, D101, D105–D106, D114, D119–D120 |

#### Which change occurred?

| Event | Immediate outcome | Decision references |
|---|---|---|
| Owner removes a family member from a property | Cancel that person’s outstanding passes and future appointments and bookings for that property. Close their open cases. The owner makes a separate decision for each vehicle and worker. Other properties remain available. | D67–D68, D93, D136–D141 |
| Administration changes the designated primary owner without a sale | Suspend family access to the affected property pending confirmation. Open property cases continue. Renters keep access with updated IDs. | D40–D42, D60, D69, D78 |
| Owner formally ends a tenancy | End the renter’s access, cancel passes and future services, revoke linked entry permissions, close open cases and transfer outstanding balances to the owner. | D87–D90, D121–D123 |
| A sale is completed | Remove the seller’s and their family’s access to the sold property. Continuing renters transfer to the buyer. | D124–D126 |
| A sole owner’s death is recorded | End the owner’s login. Existing household access continues during inheritance. On transfer, the new owner confirms each family member and active tenancies transfer automatically. | D127–D132 |
| A renter leaves while inheritance is pending | Keep the tenancy and renter login active. Once departure is confirmed, suspend entry permissions. The new owner sees “Pending closure” and can end the tenancy. | D130, D133–D135 |
| An employee leaves | Deactivate work access on the effective date. Return unfinished work to the relevant departmental queue and route pending approvals to the society super admin. | D96, D99, D118–D120 |

**Points to carry forward.** The cross-property password reset under D92 and D115–D117 affects the family member’s entire login. Department assignments route work while D108 gives each permitted staff action society-wide scope within its module. See Section 5 for refund rules, work already underway and the proposed handling of changed login IDs.

### Module 02 · Rounds 1 and 2 · Owner accounts and joint ownership

**Example.** The office registers Ayesha as the sole owner of a plot, the primary owner of a jointly owned house and a co-owner of a shop. When the office creates her login, her property switcher lists the plot and house. Her stake in the shop remains on the office register.

| Property on record | Ayesha’s role | Access through her owner account |
|---|---|---|
| Plot | Sole owner | Manage the plot and its available services. |
| House | Primary owner | Manage owner services and create or manage family member and renter accounts for this house. |
| Shop | Other co-owner | No owner access. The shop is absent from her property switcher. |

**Acceptance checks**

- A person recorded solely as a non-primary co-owner receives no login on the strength of that ownership record.
- Ayesha cannot access the shop through her owner account, including by a direct link or API request.
- If the office appoints a different primary owner for the house, Ayesha retains owner access to her plot. Her share in the house remains recorded, and the house disappears from her owner switcher. Changing the primary designation leaves the recorded ownership shares intact.

### Module 02 · Round 3 · Primary owner handover

These rules cover a change in the designated primary owner of a jointly owned property without a sale. See D124–D126 for a completed sale and D87–D90 and D121–D123 for a renter move-out. For access during inheritance and on transfer, see D127–D135.

**Example and acceptance checks.** Society administration replaces Ayesha as the primary owner of the house. Her family members have access to the house, a renter occupies the upper portion under a valid agreement, and a plumbing request is in progress.

| Check | Expected result |
|---|---|
| A family member tries to use the house’s services. | Access to the house stays suspended until the new primary owner confirms that person. Their access to any other property stays unchanged. |
| The renter opens the portal after the change. | The handover leaves the renter’s access in place. The current owner controls termination under D87. |
| The incoming primary owner opens the plumbing request. | The same request is available automatically with its existing reference, status and full history. Prior actions retain their original authors. |

### Module 02 · Round 4 · Owner sign-in and recovery

These decisions apply to owner accounts. For family accounts see D55–D60. For renter accounts see D73–D78. For staff and administrators see D100–D105.

| Check | Expected result |
|---|---|
| An owner opens the society’s sign-in page and enters a valid membership number and the password supplied by the office. | The owner can use the portal immediately and may choose to change the password later. |
| An owner changes their password voluntarily. | The new password works with the same membership number. The previous password no longer works. |
| An owner with a registered email address requests a password reset. | The system sends a reset link to the registered address. The owner can set a new password and sign in to the same account with the same property access. |

### Module 02 · Round 5 · Membership numbers and email management

| Check | Expected result |
|---|---|
| An owner acquires a second property in the same society as its sole owner. | The office links the new property to the existing membership number. The owner can select it through the same account. |
| The office creates an owner account with no email address. | The owner can sign in with the membership number and password. No password reset email can be sent until an address is registered. |
| An owner requests a change to their registered email and can still use the current address. | The owner verifies the change through the existing address. After the change, future reset links go to the updated address. |
| An owner can no longer access the registered email. | The society office assists with changing the address. |

### Module 02 · Round 6 · Number generation and account recovery

| Check | Expected result |
|---|---|
| Two societies configure different numbering rules. | Each society generates numbers using its own settings. |
| An administrator overrides a generated number with one already assigned to another person in that society. | The system rejects the duplicate and leaves the existing member’s record unchanged. A unique number can be entered manually. |
| An owner enters a first email address in profile settings. | The owner must verify that address before it can receive password reset links. |
| An owner without a registered email forgets their password. | The office verifies the owner’s identity before issuing a replacement password for the same account. |

### Module 02 · Round 7 · Family account eligibility and oversight

“Family account” describes an access role. Creating one does not establish a family relationship, occupancy, ownership or cooperative membership. The owner’s authority to add people applies to properties they manage under D35–D36. See D61–D69 for family permissions, property assignments and account removal.

| Check | Expected result |
|---|---|
| A primary owner adds a trusted person who lives elsewhere and is unrelated. | The account activates immediately. The person appears in the society administration’s account list. |
| An owner elects to give a younger household member a login. | The system does not impose an age cutoff. |
| Society administration reviews and suspends a family account. | The suspended account can no longer use its family access. |
| The primary owner changes later without a sale. | The separate handover rule in D40 still applies to family access at that property. |

### Module 02 · Round 8 · Creating a family login

| Check | Expected result |
|---|---|
| The owner selects one or more properties they manage and enters a full name as the only personal detail. | The system creates an active family account, assigns a unique login ID and generates an initial password for the owner to share. The account is visible to society administration. |
| The same owner creates another family account, even for a person with the same name. | Each account has a distinct login ID. The new account does not replace the existing one. |
| A family member signs in using the assigned ID and generated password. | The person signs in to their own family account. The owner’s password is unnecessary. |

The suffixes in D56 illustrate the format. The examples do not set a maximum number of accounts. Under D40, changing the primary owner suspends access to the affected property until confirmation. D60 specifies how the login ID changes after confirmation.

### Module 02 · Round 9 · Family passwords and login ID changes

| Check | Expected result |
|---|---|
| A family member signs in for the first time. | They may keep the generated password or change it now or later. |
| A family member forgets the password. | The current sole or primary owner or society administration can regenerate it. The replacement works for the same account and preserves its history. |
| A jointly owned house changes primary owner from member `1025` to member `2040`. | Access to that house is suspended until the incoming primary owner confirms the family member. |
| The incoming primary owner confirms the person previously using `1025-01`. | The system restores access and replaces the login ID with an available ID under `2040`, such as `2040-01`. The account retains its existing history. |
| The new owner already has an account using `2040-01`. | The system assigns a different available suffix and keeps the two accounts and their histories separate. |

### Module 02 · Round 10 · Fixed family account permissions

| # | Everyday service | What family members can do |
|---|---|---|
| 1 | Society communications | Receive and read announcements and notifications. |
| 2 | Complaints | Register and track complaints. |
| 3 | Home services | Request maintenance and home services. |
| 4 | Visitors | Create invitations and gate passes. |
| 5 | Vehicles | Register and manage vehicles. |
| 6 | Domestic staff | Register and manage domestic staff. |
| 7 | Facilities | Book society facilities. |
| 8 | Emergency contacts | Open the emergency telephone directory and call a listed number under D262. |
| 9 | Community | Participate in activities and events. |
| 10 | Directory access | Earlier permission retained for reference. The local business directory is deferred under the scope interpretation in Module 39. Emergency contact access remains available under D262. |

**Financial information.** Every active family account can see the full financial information for the properties it can access, including current bills, outstanding dues, charges, payment history and receipts. Family members can independently pay any outstanding charge for those properties under D65.

**Acceptance checks**

- When an owner creates two family accounts, both receive the same service permissions. The creation form has no individual permission switches.
- The fixed permissions apply regardless of age, relationship or residency. Any person added under D52 receives the same access, including financial visibility.
- If a module is disabled for a society, a family account cannot use that module. The fixed permissions do not override a suspension under D40 or D54.

**Design recommendation for discussion.** Before the owner creates a family login, show the access it will grant, including the selected properties, full financial visibility, independent payments, visitor passes and domestic staff management. This gives the owner a chance to review the consequences before immediate activation.

### Module 02 · Round 11 · Property selection, payments and shared records

**Example.** An owner selects House A and Shop B for a family account and leaves Plot C unselected. The owner chooses which properties the account covers. The permissions are the same for both selected properties.

| Check | Expected result |
|---|---|
| The family member opens the property switcher. | House A and Shop B are available. Plot C and its records remain inaccessible, including through a direct link. |
| Another household user booked a facility for House A and a charge is outstanding. | The family member can view the booking and pay its charge without owner approval. Only the booking creator may change or cancel it through a family account. |
| The family member creates a visitor pass. | They can manage their pass. Other family members with access to that household can view it, subject to the same rules for records they created themselves. |
| Only House A changes primary owner without a sale. | D40 suspends access to House A until the new primary owner confirms the family member. Shop B remains available. When the incoming primary owner confirms access, the same account covers both properties under D69. |

### Module 02 · Round 12 · Changes to family property access

**Example.** House A and Shop B are initially assigned to one family account. House A changes primary owner without a sale. The table shows the family member’s access through that account.

| Event | House A | Shop B | Family account |
|---|---|---|---|
| Both properties are assigned | Available | Available | One login |
| House A changes primary owner | Suspended pending confirmation | Available | Stays active |
| House A’s incoming owner confirms the family member | Available | Available | One login across both owners |
| The owner of Shop B removes Shop B | Available | Removed | Stays active for House A |
| The owner of House A removes the final property | Removed | Removed | Deactivated, with history retained |

**Working interpretation for accounts spanning owners.** Apply the earlier ID change under D60 to the single existing account. For example, after confirmation, `2040-01` replaces `1025-01` and opens both House A and Shop B. The ID is a sign-in name. Each property assignment controls access independently. The system must keep the same underlying account and history.

**Confirmed in Round 20.** Any linked owner or society administration can reset the single login password. Each owner can remove access only to the properties that owner manages. See D92–D93.

### Module 02 · Round 13 · Renter registration and activation

**Example.** The owner lives on the ground floor of House 123. The basement and first floor are rented to different people. The owner creates a separate account for each renter and records the rental start date for each portion. The basement has no recorded end date or agreement upload. The first floor has both. Both accounts activate immediately.

| Check | Expected result |
|---|---|
| An owner rents out a whole house. | The owner can assign the entire property to the renter without selecting a portion. |
| An owner registers renters for the basement and first floor of the same house. | The system keeps the two renter accounts and their rental details separate. |
| The owner omits the start date. | The form requires a start date before the owner can finish creating the renter account. |
| The owner supplies the start date and leaves the end date and agreement upload empty. | The missing optional details do not block account creation or trigger an approval queue. |
| Society administration suspends the basement renter’s account. | The suspension applies to that account. The first-floor renter’s account remains active. |

The start and end dates describe the rental period. D85–D87 define when the renter can use services and who ends access.

### Module 02 · Round 14 · Renter details and first sign-in

The owner selects a property or portion, enters the renter’s full name and supplies the rental start date. The system creates an active account and generates credentials for the owner to pass to the renter. The end date and agreement upload remain optional.

| Check | Expected result |
|---|---|
| Owner `1025` creates a basement renter account with the full name and start date. | The account activates immediately without requiring a phone number, email, CNIC, photograph or agreement upload. The system assigns a login ID such as `1025-R01` and generates an initial password. |
| The same owner adds a first-floor renter with the same full name. | The first-floor renter receives a distinct ID such as `1025-R02` and a separate initial password. The basement account remains unchanged. |
| The renter enters the assigned ID and password on the society’s sign-in page. | The renter signs in independently to the correct account. |

The sample suffixes illustrate the format. They do not set a limit on the number of renters.

### Module 02 · Round 15 · Renter passwords and handover

| Check | Expected result |
|---|---|
| A renter signs in with the generated password. | The renter can continue immediately and choose to change the password later. |
| A renter forgets the password. | Either the current owner responsible for that rental or society administration can regenerate the password. Other renters’ credentials stay unchanged. |
| The primary owner changes from member `1025` to member `2040` while the tenancy remains active. | The system updates `1025-R01` to an available ID such as `2040-R01`. The existing password still works with the new ID. The account retains its history and access to the same rented property or portion. |
| Another renter already uses `2040-R01`. | The system chooses a different available suffix, such as `2040-R02`. Both accounts retain their separate histories and credentials. |

**Recommendation for the notifications module.** Show the updated ID to the renter in the portal and make it available from the society office after identity verification. An email address and mobile number are optional, so the renter may need a way to obtain the new ID while signed out.

### Module 02 · Round 16 · Renter households and owner visibility

**Example.** The basement and first floor of one house are rented separately. The society records one primary renter for the basement and one for the first floor. Each gets a separate login, even if several people live in each portion. The owner can view activity for both rentals.

| Check | Expected result |
|---|---|
| The primary renter opens account settings. | There is no option to register household members or create additional renter family logins. |
| A property has two separately rented portions. | The owner can distinguish each rental and its activity by portion. One login per tenancy does not limit the whole property to one renter. |
| The owner reviews a renter’s activity. | All recorded activity for that rental is visible, including visitor entry history and utility payments. Viewing an item does not by itself authorize editing or cancelling it. |

**Recommendation for the renter portal.** Tell renters at first sign-in that the property owner can view their activity, including visitor records and payments.

### Module 02 · Round 17 · Renter services and financial access

| # | Everyday service | What renters can do independently |
|---|---|---|
| 1 | Society communications | Receive and read announcements and notifications. |
| 2 | Complaints | Register and track complaints. |
| 3 | Home services | Request maintenance and home services. |
| 4 | Visitors | Create invitations and gate passes. |
| 5 | Vehicles | Register and manage vehicles. |
| 6 | Domestic staff | Register and manage domestic staff. |
| 7 | Facilities | Book society facilities. |
| 8 | Emergency contacts | Open the emergency telephone directory and call a listed number under D262. |
| 9 | Community | Participate in activities and events. |
| 10 | Directory access | Earlier permission retained for reference. The local business directory is deferred under the scope interpretation in Module 39. Emergency contact access remains available under D262. |

**Billing example.** The basement and first floor of House 123 have separate renters. The table shows what the basement renter can see and pay while both tenancies are active.

| Bill or charge | Visible to basement renter | Payable by basement renter |
|---|---|---|
| Water bill assigned to the basement tenancy and its renter for payment | Yes | Yes |
| Maintenance charge assigned to the basement for viewing, with payment assigned to the owner | Yes | No |
| Utility bill assigned only to the first-floor tenancy | No | No |
| Property charge assigned only to the owner | No | No |

**Acceptance checks**

- The basement renter can request a repair and create a visitor invitation independently. The owner can review the resulting activity under D81.
- The same billing permissions apply to the portal and the API. A direct link cannot expose an unassigned bill or let a renter pay one assigned to someone else.
- If a whole property is rented, D83 and D84 still apply. Renting the entire house does not automatically assign the property’s bills to the renter.

The billing module will define who assigns charges and how shared expenses are split between portions.

### Module 02 · Round 18 · Rental dates and owner-controlled termination

**Example.** An owner creates a first-floor renter account on 1 March, with 15 March as the start date and 30 June as the end date. A separate renter occupies the basement.

| Event | Expected result |
|---|---|
| The owner creates the first-floor account on 1 March. | Full renter access begins that day, including visitor invitations. Bills remain limited to those assigned under D83–D84. |
| The end date passes without a renewal. | The first-floor renter keeps access. The system does not mark a move-out or renew the agreement automatically. |
| Society administration suspends the first-floor account. | Access is suspended, but the tenancy remains open. The administrator cannot use this action to record a move-out. |
| The current owner ends the first-floor tenancy. | Access for that rental ends. The basement renter’s account is unaffected. |
| A renter moves out early or the rental has no end date. | The same owner-only action is available. A renter or administrator cannot end the tenancy through the portal or API. |

When the owner ends the tenancy, apply D88–D90 and D121–D123. Passing the recorded end date or suspending a renter account does not trigger a move-out.

### Module 02 · Round 19 · Renter move-out

**Example.** The owner ends the first-floor tenancy at House 123. The basement tenancy remains active. The first-floor renter has an unused visitor pass, a vehicle registration, a domestic worker and a partially paid utility bill. The same worker also has separate authorization from the basement renter.

| Check | Expected result |
|---|---|
| The outgoing renter’s guest presents the unused pass. | The gate rejects the cancelled pass. The basement renter’s invitations remain valid. |
| The first-floor renter’s vehicle and domestic worker records are reviewed. | The first-floor access grants are revoked. The worker’s separate basement access remains valid. Both registration histories remain available. |
| The first-floor renter has paid PKR 3,000 toward a PKR 8,000 bill. | PKR 5,000 moves to the owner’s outstanding balance. The original bill and PKR 3,000 payment remain in the renter’s history. No second charge is created. |
| The same termination is processed again. | The owner still owes PKR 5,000 on that bill. The former renter’s active balance on it is zero. |
| The rental end date passes or administration temporarily suspends the account. | Neither event alone triggers cancellation, revocation or balance transfer under the move-out rules. |

**Suggested owner confirmation screen.** Before the owner ends a tenancy, show the property and portion, the affected passes, vehicles and staff, and the exact unpaid amount moving to the owner. This screen is a design proposal.

### Module 02 · Round 20 · Owner credentials and family accounts linked to multiple owners

| Check | Expected result |
|---|---|
| An administrator opens an eligible owner’s existing membership record and selects Create credentials. | The existing membership ID is the sign-in ID. The office supplies an initial password without repeating registration, requesting documents or starting another verification workflow. |
| One family member uses a single account for House A and Shop B, which have different owners. | Either linked owner or society administration may regenerate the password independently. The family member uses the new password for the same account and retains both property assignments. |
| The owner of House A removes the family member. | Access to House A ends. Shop B remains available through the same account. If the House A owner has no other active link to the account, that owner loses reset authority. |
| The Shop B owner then removes the last assignment. | The account is deactivated and its history is retained. |

**Confirmed in Round 28.** The requesting owner or administrator receives the replacement password and shares it with the family member. See D115–D117.

**Design recommendation.** Before confirmation, explain that the password works across every linked property and that the reset will sign the family account out on all devices. This explanation can appear on the reset screen without sending a notification.

### Module 02 · Round 21 · Staff accounts and resident access

| Check | Expected result |
|---|---|
| An administrator creates a guard’s work login. | The login must link to the guard’s employee record at that society. An unlinked login or a link to another society’s employee record is invalid. |
| A society super admin or administrator with account management permission creates a technician account. | The authorized person can create the linked work account. An administrator without that permission cannot do so. |
| A receptionist also owns a house in the society. | The receptionist signs in separately for office work and for the owner portal. The owner credentials grant no staff permissions. |
| The receptionist’s work account is deactivated. | The separate owner account continues to work while the person retains owner access. |

**Confirmed in Round 22.** Every society can maintain employees and issue work logins using its basic employee registry. The optional HR and payroll module uses those employee records when enabled.

### Module 02 · Round 22 · Employee registry and departures

| Check | Expected result |
|---|---|
| The platform super admin sets up a new society with no employees. | The first society super admin can receive credentials without creating an employee record. |
| Advanced HR and payroll are disabled. | Authorized staff can still maintain the basic registry, link ordinary work accounts and record effective employment end dates. |
| An administrator records a guard’s resignation ahead of its effective date. | Recording a future departure does not immediately deactivate the guard’s login. On the effective date the system automatically ends work access, including active work sessions, without requiring a manual step. |
| A receptionist retires and also owns a home in the society. | The work account is deactivated on the effective date. The separate resident login still works. Earlier service requests and other historical records retain their original attribution. |
| An employee is terminated while Module 32 is disabled. | The same automatic deactivation and history retention rules apply. |

### Module 02 · Round 23 · Work account credentials

| Check | Expected result |
|---|---|
| An authorized administrator creates a linked employee account for a guard. | The system generates the initial password. The administrator shares it with the guard, who signs in using their employee ID and password. |
| A regular administrator also owns a property. | They sign in to the dashboard using their employee ID and work password. Their separate membership number and resident password still open the owner portal. |
| The platform super admin appoints a society super admin without an employee record. | The appointee signs in using the username and password assigned by the platform super admin. The system does not require an employee ID. |

### Module 02 · Round 24 · First sign-in and work password recovery

| Check | Expected result |
|---|---|
| An employee, a regular administrator or the society super admin signs in for the first time. | Each can proceed to their work area without changing the initial password. Each can choose to change it. |
| A guard who also owns a house forgets their work password. | An authorized administrator can reset the guard’s work password. The owner account still uses its existing password. |
| A regular administrator forgets their password. | The society super admin can reset it. Another administrator with permission to reset employee passwords cannot use that permission to reset this account. |
| The society super admin forgets their password. | Only the platform super admin can issue a new password for that account. The society’s existing appointment remains in place. |

### Module 02 · Round 25 · Work roles, actions and record access

| Check | Expected result |
|---|---|
| Two employees share a role. The society super admin changes an individual permission for one employee. | Only that employee’s permissions change. The shared role and the other employee’s permissions stay the same. |
| A FOECHS clerk has only View in the certificates module. A No Dues Certificate application is assigned to another department. | The clerk can open the application, just like every other FOECHS application in that module. The clerk cannot create, edit, delete, approve, reject or export records. |
| The clerk attempts to export applications through a direct API request. | The export is denied because the account lacks Export permission. |
| The clerk tries to open a certificate record from another society or a FOECHS module outside their permissions. | Both requests are denied. |
| The clerk signs in separately as a renter. | The renter account retains its own access limits. The clerk’s work permissions do not carry over. |

### Module 02 · Round 26 · Multiple roles, overrides and fresh sign-in

| Check | Expected result |
|---|---|
| A clerk has an accounts role and a property transfer role. | The same work login provides the actions granted by both roles, within the clerk’s own society and enabled modules. |
| Both roles grant Export in the same module. The society super admin removes Export for this clerk. | The clerk loses Export in that module even though both roles grant it. Colleagues with those roles retain their own permissions. |
| Neither role grants Approve in the certificates module. The society super admin grants it to this clerk individually. | After a fresh login, the clerk can approve eligible applications. Other clerks’ permissions are unchanged. |
| A shared role changes the permissions of several employees who are signed in. | Each affected employee must sign in again. Previous work sessions cannot perform further actions, including through the API. |
| An employee has the work dashboard open on two devices and a separate owner session. The society super admin changes that employee’s work permissions. | Both work sessions end. The owner session remains active, and the employee sees the revised permissions after signing back in to work. |

### Module 02 · Round 27 · Society work account audit log

| Check | Expected result |
|---|---|
| An administrator creates a guard’s work account. The guard signs in, has a password reset, is suspended and is later reactivated. | The society work account log shows creation and suspension only. |
| The society super admin changes an individual permission. The system ends the employee’s work sessions under D111. | The permission change identifies only the responsible administrator, the affected account, the date and the time. The automatic sign-outs produce no additional entries in this log. |
| A shared role change affects several employees. | The log identifies each affected account with the responsible administrator, date and time. It retains no list of old or new permissions. |
| The society super admin and a regular administrator with explicit audit access open the log. | Each can review work account events for their own society. Neither can retrieve another society’s log. |
| An administrator can manage employee accounts but lacks audit permission. | Both the dashboard and the API deny access to the work account log. |

These decisions cover the society work account log. The platform super admin’s activity follows D18. Audit requirements for transactions and other operational records remain separate.

### Module 02 · Round 28 · Family password resets across multiple owners

| Check | Expected result |
|---|---|
| A family member uses one login for House A and Shop B under two owners. The owner of House A resets the password. | The system shows the replacement password to the requesting owner for direct sharing with the family member. The owner of Shop B receives no password or notification. |
| An authorized society administrator resets the same account without an email address or phone number on file. | The administrator sees the new password and shares it with the family member. The system sends no reset alerts to the family member or either owner. |
| The family member is signed in on a phone and a laptop at the time of the reset. | Both sessions end. Neither can use the old session or password to open a record. Separate owner and administrator accounts stay signed in. |
| The family member signs in again using the existing login ID and new password. | The same account still has its history and access to both House A and Shop B. No property assignment changes. |

### Module 02 · Round 29 · Staff departure and handover

| Check | Expected result |
|---|---|
| A supervisor gives advance notice of retirement. | Recording the future date leaves current assignments in place. The handover takes effect when work access ends under D99. |
| At departure, the supervisor has three unresolved water complaints and two open sanitation jobs. | The water department receives three unassigned cases and sanitation receives two. Each original case retains its progress and history. Completed work stays attributed to the supervisor. |
| A transfer officer leaves with one application under document review and another awaiting the officer’s approval. | The first returns to the transfer department’s unassigned queue. The second goes directly to the society super admin for a decision, stays pending and appears only once. |
| A regular administrator with Edit permission but no reassignment permission tries to change the responsible employee. | The dashboard and API deny reassignment. The society super admin or an administrator explicitly authorized to reassign work can make the change. |

### Module 02 · Round 30 · Renter complaints, appointments and bookings at move-out

| Check | Expected result |
|---|---|
| The owner ends the first-floor tenancy. The renter reported a leaking pipe, and a different renter reported another issue. | The first-floor complaint closes automatically. It does not move to the owner or count as proof of a repair. The other renter’s case stays open. |
| The departing renter has a pending maintenance request, an upcoming electrician visit and a completed cleaning visit. | The request closes, the electrician visit is cancelled and the completed visit remains in the history. |
| The renter has paid for a confirmed community hall reservation next month. | The reservation is cancelled automatically. Apply the relevant refund policy to determine whether any money is due back. |
| The rental end date passes, an administrator suspends the account or the designated primary owner changes without a sale while the tenancy continues. | None of these events triggers D121–D123. The tenancy must be ended by the owner under D87. |

**Implementation note for Modules 26, 27 and 39.** See Section 5 for work in progress, service visits underway and cancellation and refund policies.

### Module 02 · Round 31 · Completed property sale

| Check | Expected result |
|---|---|
| Ahmed submits a sale application for his only house. | The application alone leaves account access unchanged. The handover takes effect when society administration completes the transfer. |
| The office completes the sale of Ahmed’s last property to Bilal. | Ahmed’s owner account deactivates automatically. He loses owner access to the house, including through existing sessions. His ownership, payment and service history remains intact. |
| A different seller keeps a second property as its sole owner. | The sold property disappears from the property switcher and cannot be opened through a direct link. The seller can still manage the second property. |
| One family member has only Ahmed’s house. A second family member also has access to a shop under another owner. | Both lose access to the house immediately. The first login deactivates with history preserved. The second login still works for the shop. |
| A ground-floor renter stays in Ahmed’s house after Bilal buys it. Ahmed’s membership number is 1025 and Bilal’s is 2040. | The existing tenancy moves to Bilal automatically. The renter’s login changes from `1025-R01` to `2040-R01` if available, or another unique suffix. The renter keeps the same password, history and ground-floor access. |
| The continuing renter has a valid gate pass, an unpaid bill, an open complaint and a future hall booking. | The sale alone does not cancel the pass or booking, transfer the bill to the owner or close the complaint. The tenancy is still active. |

**Sale handover.** Apply D247 to the seller’s pending applications and future bookings. See Section 5 for the proposed handling of changed login IDs.

### Module 02 · Round 32 · Access while inheritance is pending

| Check | Expected result |
|---|---|
| The society officially records the death of a sole owner whose account is signed in on two devices. | Both devices lose owner access and the old credentials cannot sign in again. Ownership, payment and service records remain available to authorized staff. No successor is assigned by this action. |
| A family member uses their own login to pay an outstanding bill and request maintenance during the transfer process. | Both actions remain available under the existing family permissions. The family member receives no new authority to manage other accounts. |
| An upper-floor renter uses login `1025-R01` while the transfer is pending. | The same ID and password continue to work for the existing rental. The renter can still view and pay only assigned charges. Existing passes and bookings remain subject to their usual terms. |
| A family or renter account was already suspended before the death was recorded. | Recording the death preserves that suspension. It does not reactivate previously unavailable access. |

**Confirmed in Round 33.** A tenancy stays on record during the inheritance process even if the renter has moved out. D130–D132 cover the handover to the incoming owner.

### Module 02 · Round 33 · Inheritance handover

| Check | Expected result |
|---|---|
| A renter vacates the basement before the society completes the inheritance transfer. | The tenancy remains open. Neither administration nor a family member can end it on behalf of the deceased owner. The login remains active. When the office confirms departure, D134 suspends entry permissions. |
| The transfer is pending and a family member can access both the house being inherited and another property. | Existing access continues under D128. On transfer, access to the inherited house alone is suspended. The other property stays accessible. |
| The incoming primary owner confirms one of two family members. | Only the confirmed person regains access to the inherited house. Their existing account and history are retained. The other person’s access to this house remains suspended pending confirmation. |
| A renter continues to occupy the upper floor. The owner’s membership number changes from 1025 to 2040 on transfer. | The tenancy moves automatically. Login `1025-R01` changes to `2040-R01` if available, or another unique suffix. The same password, history, rental assignment and access continue. No new account or approval is required. |
| The incoming owner ends the open tenancy of the renter who vacated the basement. | Apply the ordinary move-out rules under D88–D90 and D121–D123 to that tenancy only. The upper-floor renter remains unaffected. |

### Module 02 · Round 34 · Vacated tenancy pending closure

| Check | Expected result |
|---|---|
| During inheritance, the office confirms that the basement renter has left. An upper-floor renter still lives there. | The basement renter can still sign in. The tenancy stays open. Visitor passes, vehicle entry and domestic staff entry sponsored by the basement tenancy stop working immediately. The upper-floor renter’s permissions are unaffected. |
| A visitor presents an unexpired pass issued before the departure was confirmed. | The gate refuses entry under that pass. A replacement invitation cannot authorize entry through the suspended tenancy either. |
| A domestic worker also has independent entry permission at another property. | Suspension applies only to the vacated tenancy. The other valid authorization continues. |
| The inheritance transfer is completed. | The incoming owner sees “Pending closure” against the vacated tenancy without a separate alert. The active login follows D132. The handover does not restore gate access. |
| The new owner ends the tenancy. | The renter loses access for that tenancy. Apply D88–D90 and D121–D123 once, preserving historical records. |

**Implementation note.** Check the tenancy’s entry permissions when issuing and validating passes. An active login alone cannot authorize gate entry.

### Module 02 · Round 35 · Entry permissions when an owner removes family access

| Check | Expected result |
|---|---|
| An owner removes a family member from House A. Both the owner and the family member issued invitations there. | Only the removed member’s outstanding invitations and passes for House A are cancelled. A previously issued pass from that member fails at the gate. The owner’s own invitations remain valid. |
| The family member registered a household car and a motorcycle. The owner retains the car and revokes the motorcycle. | The car keeps its existing entry permission. The motorcycle can no longer enter using the revoked registration. |
| The owner retains the cleaner and revokes the driver. The driver has separate permission at Shop B. | The cleaner’s existing permission at House A remains valid. The driver loses access through House A and keeps the separate authorization at Shop B. |
| The removed family member also has access to Shop B. | Their login and permissions for Shop B continue under D93. Retaining a car or worker at House A does not restore the member’s own access there. |
| House A was the family member’s only assigned property. | The account deactivates under D68 with history preserved. The owner’s individual choices for vehicles and workers still apply. |

**Design recommendation.** Show the property name and the number of invitations and passes that will be cancelled. List each vehicle by registration number and each worker by name, with separate Retain and Revoke controls.

### Module 02 · Round 36 · Pending services when an owner removes family access

| Check | Expected result |
|---|---|
| A family member and another household user each submitted a maintenance request at House A. The owner removes the family member. | The removed member’s open request closes automatically and retains its history. The other user’s request stays open. |
| The removed member has a future electrician appointment, a completed cleaning visit and a paid hall reservation through House A. | Cancel the electrician appointment and the hall reservation. Apply the booking’s refund policy once and preserve the completed visit. |
| The member retains access to Shop B, with an open complaint and a future booking there. | Both records at Shop B continue unchanged. The same login can still access Shop B. |
| House A is the member’s last assigned property. | The same closure and cancellation rules apply. The login deactivates and historical records remain available to authorized users. |
| Access is temporarily suspended because the designated primary owner changes without a sale. | D40–D42 apply. The plumbing request carries over to the incoming owner. A temporary suspension alone does not trigger the removal workflow. |

**Design recommendation.** On the removal screen, show the count of items that will close or cancel automatically, separate from the vehicle and worker decisions. Show the applicable refund terms for each paid booking without promising a refund before its policy is applied.

### Module 03 · Finalized departments and organization

The 18 rounds and final onboarding clarification cover 53 decisions, D142–D194. A small society can start with one department, one shared queue and no subdepartments. It can later add departments and assign people without changing how existing records are identified.

| Area | Confirmed operating rules | Decisions |
|---|---|---|
| Structure | One primary department per employee, optional additional assignments and one level of subdepartments. Heads and supervisors are optional. | D142–D147 |
| Leadership | The society super admin appoints HODs. Heads report directly to that administrator and can supervise more than one unit. | D148–D155 |
| Approval | A person holding both posts can complete both steps with the required permissions. Self-approval is permitted within the configured authority and limits. | D156–D159 |
| Leave and return | Acting HODs inherit permissions and limits. The permanent HOD confirms return in the portal. The first valid decision closes a shared approval step. | D160–D172 |
| Work queues | Each department has one shared queue. Routing uses categories and rules. Manual assignment, self-assignment and automatic distribution are available. | D173–D178 |
| Distribution | Check specialization and availability. For lowest workload, count selected statuses across departments and randomly break ties among the eligible minimum. | D179–D184 |
| Archival | Redirect new requests, resolve existing work, preserve history and handle employees and subdepartments before retiring the department. | D185–D190 |
| Initial setup | An empty selection creates General. All other selections include General Administration exactly once. Subdepartment templates are optional. | D191–D194 |

### Module 03 · Round 1 · Departments and employee assignments

**Example.** Engineering is Ayesha’s primary department. She also works with Maintenance and Water Supply. Engineering has three subdepartments, Civil Works, Electrical Works and Road Maintenance. All three sit directly under Engineering.

| Check | Expected result |
|---|---|
| Two societies select the same department templates. One society super admin renames Engineering, adds a department and archives an unused department. | Only that society’s list changes. Existing societies and the template for future societies keep their own names and departments. |
| A society adds Civil Works and Electrical Works under Engineering, then attempts to place another unit under Civil Works. | The first two additions succeed. The third level is rejected. |
| Ayesha works in Engineering, Maintenance and Water Supply. | Her employee record identifies Engineering as primary and lists the other two as additional departments. The system prevents two simultaneous primary assignments. |
| Ayesha joins Water Supply but has no approval permission. | The assignment alone does not confer approval authority. Her authorized actions still cover the society’s records within the relevant modules under D108. |
| Ayesha leaves with a Maintenance task and a Water Supply task. | Each task returns to the responsible department’s queue under D118. Any application awaiting her approval follows D119. |

**Confirmed in Round 18 and D194.** Leaving the selection empty creates one General department that can be renamed. Selecting any department includes General Administration exactly once.

### Module 03 · Round 2 · Department heads and reporting lines

**Example.** Ayesha’s primary department is Engineering. She also works with Maintenance and Water Supply. The Engineering HOD is her main reporting officer. The Maintenance HOD oversees her repair assignments, and the Water Supply HOD oversees her work on water supply issues. If Engineering appoints an Electrical Works supervisor, that supervisor reports to the Engineering HOD.

| Check | Expected result |
|---|---|
| A society creates Engineering before selecting its head. | The department can be saved with the position vacant. A head can be appointed later without recreating the department. |
| Engineering creates Civil Works and Electrical Works and appoints a supervisor only for Electrical Works. | Both subdepartments remain available. The Electrical Works supervisor reports to the Engineering HOD. Civil Works can remain without a supervisor. |
| Ayesha takes on a Maintenance assignment while Engineering remains her primary department. | The Maintenance HOD supervises that assignment. The Engineering HOD remains her main reporting officer. |
| Ayesha completes a Water Supply assignment. | The Water Supply HOD supervises work for that department. The assignment does not change the reporting line for Engineering or Maintenance work. |

**Permission boundary.** Reporting lines describe supervision. D106–D111 govern access to records and actions, and D120 controls work reassignment. The reporting structure alone does not authorize an approval or reassignment.

### Module 03 · Round 3 · Appointments and HOD vacancies

| Check | Expected result |
|---|---|
| A regular administrator or a serving HOD attempts to appoint, replace or remove a department head. | The dashboard and API reserve those actions for the society super admin. |
| The Engineering HOD appoints a supervisor for Electrical Works under Engineering, then tries to replace a supervisor in Maintenance. | The Engineering appointment is allowed. The Maintenance change requires the Maintenance HOD or the society super admin. |
| Engineering is Ayesha’s primary department and Maintenance is an additional department. Engineering has no HOD. | The society super admin automatically becomes Ayesha’s main reporting officer and covers Engineering supervision. The Maintenance HOD continues to supervise her Maintenance work. |
| Engineering has an HOD, but Maintenance has none. | The Engineering HOD remains Ayesha’s main reporting officer. The society super admin covers her Maintenance work only. |
| An HOD leaves the position vacant while a subdepartment supervisor remains in place. | The supervisor reports to the society super admin during the vacancy. When the incoming HOD takes office, reporting returns to the HOD without changing the supervisor’s appointment or employees’ department assignments. |

**Scope.** D150 covers a vacant post. D160–D172 cover temporary absence while the employee still holds the post. D118–D120 cover an employee leaving the organization.

### Module 03 · Round 4 · Leadership eligibility and combined responsibilities

**Example.** Ahmed works primarily in Engineering. The society super admin appoints him to head Engineering, Maintenance and Water Supply. He can also supervise Electrical Works within Engineering. The four appointments share one employee record and work login.

| Check | Expected result |
|---|---|
| A registered technician has an active employee login and no administrator role. | The technician is eligible for either leadership position, including outside their current department. |
| An employee has no active work login, or has only a resident login. | The employee is ineligible for a new leadership appointment until their work account is active. |
| A society super admin appoints an existing HOD to head another department. | The existing appointments remain in place. There is no fixed limit on simultaneous HOD appointments. The employee retains one primary department. |
| The society super admin assigns the Engineering HOD to supervise Electrical Works within Engineering. | Both appointments are valid. The supervisor post remains attached to Electrical Works and the HOD post to Engineering. |
| A department head holds both posts but lacks approval permission for a module. | The appointments alone do not confer that permission. D106–D111 continue to govern the actions available to the employee. |

### Module 03 · Round 5 · Reporting, appointments and combined approval

**Example.** Ahmed heads Engineering. The society super admin also appoints him to supervise Electrical Works. A technician submits a purchase request that requires supervisor, HOD and Finance approval. If Ahmed has both relevant permissions, his single approval completes the first two steps. Finance still has its own decision to make.

| Check | Expected result |
|---|---|
| Ahmed heads Engineering and Maintenance. | For both departments he reports directly to the society super admin. His primary department does not change that reporting line. |
| Ahmed attempts to appoint himself Electrical Works supervisor, including as a replacement. | The dashboard and API block self-appointment. The society super admin may appoint Ahmed. He can still appoint a different eligible employee under D149. |
| Ahmed holds both relevant posts and has both permissions for the technician’s request. | One approval completes the supervisor and HOD steps. The system does not ask Ahmed to approve twice or send the second step to the society super admin solely because the posts overlap. |
| An individual override under D110 removes Ahmed’s HOD approval permission. | He cannot complete both steps with one approval. The HOD step escalates to the society super admin under D157. |
| The supervisor and HOD are different people, or the employee holds both permissions but only one relevant post. | The combined rule does not apply. The workflow keeps the two steps separate. |

### Module 03 · Round 6 · Approval exceptions and self-approval

| Check | Expected result |
|---|---|
| An appointed supervisor lacks permission to approve a purchase request. | The pending step goes directly to the society super admin under D157. The supervisor post is occupied, so the vacancy rule does not apply. |
| Electrical Works has no supervisor and the Engineering HOD is authorized for the supervisor step. | The Engineering HOD receives the pending step. If the workflow also requires HOD approval, the two steps stay separate under D156 because the HOD holds only one of the posts. |
| The supervisor post is vacant and the parent HOD lacks the required permission. | The society super admin receives the pending step. The workflow does not skip it or restart earlier approvals. |
| A technician submits an expense request and has permission to approve it within the applicable limit. | The technician may explicitly approve their own step. Submission alone leaves the request pending. Any additional required Finance review remains in place. |
| An employee holds both relevant appointments and is authorized for both steps of their own request. | One explicit approval can satisfy the supervisor and HOD steps under D156 and D159. This does not authorize the employee to appoint themselves under D155. |

**Scope.** A vacant supervisor post and an appointed supervisor who lacks permission trigger different routes. See D160–D172 for temporary leave.

### Module 03 · Round 7 · Temporary absence and acting responsibilities

**Example.** The Engineering HOD takes 15 days of leave. The society super admin appoints Ayesha as acting HOD for that period. Three purchase requests already await Engineering approval. Two more reach that step during her appointment. All five route to Ayesha, subject to the permission check for each request.

| Check | Expected result |
|---|---|
| The society super admin schedules coverage for Engineering in advance. | The permanent HOD remains appointed. Coverage starts on the specified date and applies to Engineering. If the HOD remains absent at the planned end date, coverage continues under D168. |
| The Electrical Works supervisor takes leave while the Engineering HOD is present. | The Engineering HOD automatically covers Electrical Works and receives both its pending and incoming approvals. Other subdepartments keep their own assignments. |
| A purchase request has passed supervisor review and awaits Engineering HOD approval when coverage starts. | Only the pending Engineering step moves. The prior supervisor decision and its attribution remain intact. A later Finance step still follows its own workflow. |
| The temporary replacement lacks permission for one of the pending steps. | That step escalates to the society super admin under D157. The replacement handles other steps for which they are authorized. |

### Module 03 · Round 8 · Acting permissions and return from leave

**Example.** The Engineering HOD is away for 15 days. The Electrical Works supervisor is away on days 4 through 8. Ayesha serves as acting Engineering HOD during the full 15 days.

| Period | Engineering HOD work | Electrical Works supervisor work |
|---|---|---|
| Days 1–3 | Ayesha takes over pending and incoming HOD approvals. | The regular supervisor continues working. |
| Days 4–8 | Ayesha continues covering the HOD position. | The society super admin directly handles pending and incoming supervisor approvals. |
| Days 9–15 | Ayesha continues covering the HOD position. | The supervisor returns and automatically receives unfinished supervisor approvals. |
| Day 16 | The regular HOD returns and receives all outstanding HOD approvals. Ayesha’s temporary permissions expire. | The supervisor continues working. |

| Check | Expected result |
|---|---|
| An acting appointment starts and later expires. | All permissions from the absent HOD apply during the appointment. The temporary grant ends at handover to the returning HOD. A late return extends coverage under D168. The acting employee retains their independently held permissions. D110–D111 govern individual overrides and work sessions when permissions change. |
| The permanent HOD returns before the supervisor. | The HOD resumes the HOD’s own pending approvals under D165 and automatically covers the still-absent supervisor under D161. When the supervisor returns, unfinished supervisor approvals return to that supervisor. |
| Ayesha approved a request during coverage and it now awaits Finance. | Finance retains the current step. The HOD’s return does not reopen the decision or change its attribution. |
| A request still awaits HOD approval at handover. | It returns once to the original HOD at the same step. No duplicate approval is created. |

### Module 03 · Round 9 · Permission changes, financial limits and extended leave

**Example.** Ayesha normally has a PKR 50,000 approval limit. The Engineering HOD has a PKR 500,000 limit. Ayesha covers Engineering for 15 days, but the HOD returns on day 19. The figures illustrate the rule and are not default society limits.

| Check | Expected result |
|---|---|
| The office grants the HOD a permission and later withdraws it while Ayesha is acting. | The inherited permission follows both changes. If her effective work permissions change, D111 requires a fresh work login. |
| Ayesha reviews a PKR 300,000 purchase at the Engineering HOD step. | With the required permission she can approve that step under the PKR 500,000 limit. Any additional Finance step remains pending. A PKR 510,000 request exceeds her authority for this role. |
| Day 16 arrives and the HOD is still absent. | The acting appointment continues automatically. Ayesha keeps the inherited permissions and PKR 500,000 HOD limit, retains her pending HOD items and receives new ones. No manual extension or duplicate assignment is needed. |
| The HOD selects “Return to duty” in the portal on day 19. | The temporary permissions and limit end. Ayesha retains her independently held permissions and ordinary PKR 50,000 limit. Unfinished HOD approvals return to the HOD at their current stage. Completed decisions keep their original attribution. |

### Module 03 · Round 10 · Shared access and extension notices

| Check | Expected result |
|---|---|
| During leave, the permanent HOD signs in to review a purchase request that has been routed to the acting HOD. | The permanent HOD retains full access under existing permissions. The acting appointment and approval routing continue. Signing in alone does not establish a return to duty. |
| The scheduled end date passes while the permanent HOD is still absent. | The appointment extends under D168. The society super admin, permanent HOD and acting HOD each receive an extension notice. |
**Revised in Round 11.** The permanent HOD confirms their return through the portal under D169. The attendance-based return and its manual fallback have been superseded.

### Module 03 · Round 11 · Return to duty and simultaneous decisions

**Return to duty.** The permanent HOD selects “Return to duty” in their own work portal. The system ends the acting appointment, withdraws temporary permissions and the inherited financial approval limit, and returns unfinished HOD approvals at their current steps. Completed decisions retain their original attribution. No separate backup confirmer was designated.

| Check | Expected result |
|---|---|
| The permanent HOD signs in, checks in for attendance or approves a request while on leave. | None of these events ends the acting appointment. D168 continues to apply if the planned end date passes. |
| The HOD selects “Return to duty” with advanced HR and payroll disabled. | The same handover occurs without an attendance record or further approval. Repeating the action cannot duplicate a handover. |
| Both officers open the same purchase request. The acting HOD approves first and the permanent HOD then tries to reject the same step. | The first valid approval stands. The later response cannot change the outcome. Any required Finance step proceeds once. |
| The permanent HOD submits a valid rejection first. | That step closes with the rejection. A later approval cannot reverse it, even if the acting HOD had opened the request earlier. |
| An officer submits an action without permission or above their limit. | The attempt does not count as a valid decision. Existing permission, escalation and financial rules still apply. |
| The acting HOD submits an old approval screen after handover. | Recheck current authority. Expired acting permissions cannot authorize a decision. |

**Implementation recommendation.** Have the API check authorization and save a decision only while the requested step is still pending, in one transaction. If the step has already closed, show the saved outcome and refresh the queue.

### Module 03 · Round 12 · Routing and departmental work queues

**Example.** A resident reports a broken streetlight. A configured rule routes the complaint to Engineering and marks it as Electrical Works. It appears once in Engineering’s shared queue. Selecting Electrical Works shows that same complaint. If Engineering uses self-assignment, an eligible employee can claim it. Other departments can use different assignment methods.

| Assignment method | How a new item gets an assignee |
|---|---|
| Manual assignment | An authorized person selects the employee responsible for the item. |
| Employee self-assignment | An eligible employee claims an unassigned new item from the shared queue. |
| Automatic distribution | The system selects an eligible employee using the department’s distribution rule. |

| Check | Expected result |
|---|---|
| Engineering receives one Electrical Works complaint and one Civil Works application. | The unfiltered queue shows two items. Each subdepartment filter shows its own item. Clearing the filter restores the same two records. |
| A technician claims the streetlight complaint from the Electrical Works view. | The department view shows the same reference and assignee. Another employee cannot claim the already assigned item. |
| Engineering uses self-assignment, Finance uses manual assignment and Maintenance uses automatic distribution. | Each new item follows its receiving department’s setting. No department’s choice changes another department’s method. |
| An employee leaves with an unfinished complaint and an application awaiting their approval. | The complaint returns to the unassigned section of its department’s queue with its history. D120 governs who can assign it again. The pending approval goes directly to the society super admin under D119. |

### Module 03 · Round 13 · Routing rules and automatic distribution

**Example.** A society selects General Administration as its default department. A streetlight complaint matches an Engineering rule and enters Engineering’s shared queue. An application that matches no rule enters General Administration’s queue instead. Each department uses its own assignment method.

| Check | Expected result |
|---|---|
| The Engineering HOD edits a streetlight category and tries to change a Finance routing rule. | The HOD can edit the Engineering configuration. A Finance rule requires the Finance HOD or the society super admin. An employee who heads both departments can manage both under D152. |
| Two societies select different default departments. Each receives an unmatched request. | Each request enters its own society’s configured department once. The original request and its reference are preserved. |
| A department has three eligible employees in the rotation A, B, C. Four new items arrive with A next in line and eligibility unchanged. | Round-robin assigns the four items to A, B, C and A respectively. |
| A department uses lowest active workload. Its three eligible employees have four, one and three active tasks. | The employee with one active task receives the next item. Another department’s rotation remains unchanged. |
| A complaint matches an Engineering rule, but no eligible technician is available. | Keep the complaint in Engineering’s queue as unassigned and notify the Engineering HOD under D181. The absence of a technician does not trigger D177. The department has already been identified. |

### Module 03 · Round 14 · Automatic assignment eligibility and availability

**Example.** A streetlight complaint reaches Engineering. Its routing rule specifies Electrical Works and the streetlight repair category. The following employees illustrate the checks performed before using round-robin or lowest active workload.

| Employee | Assignment and availability | Result for this complaint |
|---|---|---|
| Ayesha | Electrical Works, streetlight repairs, active account, on duty | Eligible |
| Bilal | Civil Works, road repairs, active account, on duty | Excluded by the work requirements |
| Farah | Electrical Works, streetlight repairs, approved leave | Excluded during leave |
| Imran | Electrical Works, streetlight repairs, off duty | Excluded for this shift |
| Sara | Electrical Works, streetlight repairs, inactive work account | Excluded even when shift data is missing |

| Check | Expected result |
|---|---|
| Bilal has fewer open tasks than Ayesha or comes next in the rotation. | Only Ayesha qualifies in the example. Both distribution methods select her. |
| A society uses the basic registry without shift or leave data. | Check work account status and work requirements. A missing schedule alone does not exclude an otherwise eligible employee. |
| A department has no subdepartments. | Match department and configured work categories or specializations without requiring a subdepartment. |
| Ayesha goes off duty and no other qualified electrician is available. | The complaint remains unassigned in Engineering’s shared queue, visible through the Electrical Works filter. Notify the Engineering HOD. Do not duplicate or redirect the complaint. |

**Scope.** These checks govern automatic work distribution. They leave the authorization rules in D108, the handover of returned work in D118–D120 and the HOD’s portal access during leave in D170 unchanged.

### Module 03 · Round 15 · Workload across departments and ties

**Example.** Engineering uses lowest active workload. In this example, administration has selected Assigned and In progress as the counted statuses. These are illustrative settings. Ahmed and Bilal both qualify for a new Engineering task.

| Eligible employee | Engineering | Maintenance | Total counted tasks |
|---|---:|---:|---:|
| Ahmed | 2 | 8 | 10 |
| Bilal | 5 | 1 | 6 |

Bilal receives the task. His combined workload is lower even though Ahmed has fewer Engineering tasks.

| Check | Expected result |
|---|---|
| Ahmed has four additional tasks awaiting materials. That status is excluded in this example. | His total stays at 10. If administration includes that status, his total becomes 14 for the next comparison. |
| A different comparison has workloads of 6, 6 and 9 among three available, qualified employees. | Only the two people with 6 tasks enter the random draw. The person with 9 tasks cannot receive the item. |
| One of the two people with 6 tasks is on approved leave. | Apply D180 before comparing totals. The remaining person with 6 tasks receives the item directly. |
| The same task appears in a department queue and a filtered subdepartment view. | Count the task once under D174 and D182. |
| No candidate qualifies or is available. | D181 applies. Leave the task unassigned in the department’s shared queue and notify the HOD. |

### Module 03 · Round 16 · Department archival and employee replacements

**Example.** Water Supply is being retired. Administration selects Maintenance as Sana’s new primary department and Engineering as Bilal’s. One unassigned leak complaint and one application awaiting approval still belong to Water Supply. Both must be resolved before the department can be archived.

| Check | Expected result |
|---|---|
| All work is resolved, but only Sana has a replacement primary department. | Archival remains blocked until administration selects Bilal’s replacement as well. |
| Both employee replacements are selected, but a complaint remains unassigned and an application awaits approval. | Both items block archival. Resolving one still leaves the other outstanding. |
| A subdepartment filter hides the remaining request, or its status is excluded from workload calculations under D183. | The request still blocks archival. Check all unresolved departmental work regardless of filters and workload settings. |
| A task entered the department’s queue just before redirection began. | Check again at confirmation. If the task remains unresolved, block archival until it is resolved. |
| All replacements have been selected and all work is resolved. | The two checks in D186–D187 pass. Archiving retains the former department’s history, including who handled each case. |

**Design recommendation.** Show employees still needing a replacement and unresolved work in separate lists on the archive screen. Link each item to the relevant employee or case so administration can finish the handover.

### Module 03 · Round 17 · Department archival and new requests

**Example.** Water Supply is preparing for archival. General Administration is the default department. An existing leak complaint stays with Water Supply until resolution. A new leak complaint that would have gone to Water Supply goes to General Administration. A complaint already routed to Security continues to go to Security.

| Check | Expected result |
|---|---|
| Water Supply is itself the default department. | Administration must select a different active default before redirection can start. If no other active department is available, a replacement must be made available first. |
| Water Supply has two subdepartments, Pump Operations and Tanker Dispatch. | Administration can move Pump Operations to Maintenance and separately archive Tanker Dispatch. Neither choice automatically resolves open cases. |
| An employee has Engineering as primary, with Water Supply and Maintenance as additional departments. | Archiving Water Supply removes only that additional assignment. Engineering and Maintenance remain linked. The employee’s previous Water Supply assignment remains in history. |
| A new request matches a rule pointing to the retiring department after redirection starts. | The active default department receives the request once and applies its normal assignment method. No copy remains in the retiring queue. |
| All new requests have been redirected, but an older application awaits approval. | D187 still blocks archival. The original application must reach resolution before the department can be archived. |

**Design recommendation.** Use an explicit “Start archival” action to begin redirecting incoming work. Before final confirmation, show the replacement default where needed, each subdepartment’s destination, remaining primary assignments and unresolved work. Opening the review screen alone should leave routing unchanged.

### Module 03 · Round 18 · Society onboarding

**Small society example.** A society skips department selection. The system creates General and routes unmatched requests to its shared queue. The society super admin can rename it Society Office. The same queue, existing cases and default routing remain in place. The society can add Maintenance later and direct repairs there.

#### Selectable department templates

These 14 departments are available for selection. Any nonempty selection includes General Administration. Skipping all templates creates only General. The subdepartment examples illustrate optional choices.

| No. | Department | Optional subdepartment examples |
|---|---|---|
| 1 | General Administration | Reception, Correspondence |
| 2 | Membership & Transfers | Membership, Transfers, Verification |
| 3 | Accounts & Finance | Collections, Payments, Accounting |
| 4 | Engineering & Development | Civil Works, Electrical Works, Roads |
| 5 | Building Control | Map Approval, Inspections |
| 6 | Maintenance | Repairs, Plumbing |
| 7 | Security | Gate Operations, Patrolling |
| 8 | Resident Services | Complaints, Facilitation |
| 9 | Water Supply | Tube Wells, Tankers |
| 10 | Sanitation | Waste Collection, Sewerage |
| 11 | Horticulture | Parks, Landscaping |
| 12 | Legal Affairs | Litigation, Documentation |
| 13 | HR & Payroll | Personnel, Attendance, Salaries |
| 14 | Procurement & Inventory | Purchasing, Stores |

#### Acceptance checks

| Check | Expected result |
|---|---|
| The society super admin continues with no departments selected. | Create exactly one department named General, with one shared queue and no required subdepartments. An unmatched request reaches General. |
| The administrator renames General to Society Office. | Unmatched requests still reach the same department. Its existing work and assignments stay linked. |
| The administrator selects General Administration, Maintenance and Security. | Create those three departments. General Administration receives unmatched requests. No extra General department is created. |
| Only Security is selected, with Gate Operations as its only subdepartment. | Create Security and General Administration. Security has a single shared queue with a Gate Operations filter. Patrolling is omitted. General Administration receives unmatched requests. |
| Only General Administration is selected. | Create that department once. It receives unmatched requests, and the single-department dashboard applies. |
| Maintenance and Security are selected without General Administration. | Create three departments including General Administration. Send unmatched requests to General Administration. |
| All 14 departments are selected and all subdepartment templates are skipped. | The society starts with 14 departments and no subdepartments. Other societies keep their own configuration. |
| The only department is about to be archived. | D190 requires another active default before redirection starts. Renaming the existing department remains possible without archiving it. |

**Final onboarding clarification.** D194 applies during initial setup. An administrator who later adds a department to a society that started with General can retain the existing default under D177. The initial setup rule does not create another department during routine edits.

### Module 04 · Round 1 · Society overview and one-department dashboard

The society super admin’s dashboard brings four areas together. The examples below illustrate the direction. D203–D229 define the selected indicators and actions. The exact layout is a design choice.

| Confirmed area | Examples for discussion |
|---|---|
| Society statistics | Registered properties, occupied homes and vacant plots |
| Pending work | Applications awaiting approval, open complaints and unassigned tasks |
| Finances | Collections, outstanding balances and overdue payments |
| Alerts | Urgent service disruptions and items needing attention |

#### Dashboard acceptance checks

| Check | Expected result |
|---|---|
| The society has only General, only General Administration or a single renamed department. | Show the simplified dashboard automatically in all three cases. Suppress controls that only compare or switch between departments. |
| The administrator renames the only department or creates a subdepartment. | The dashboard remains simplified. A subdepartment is a unit within its parent under D143 and D174. |
| The society adds a second active department. | Department controls can appear where relevant. The four overview areas remain available for enabled modules. |
| Archival leaves one active department. | Simplify the dashboard automatically. Archived history stays available under D185. |
| A society has disabled a module. | Its dashboard omits information and actions from that module under D06. Simplifying the layout does not change permissions. |

### Module 04 · Round 2 · Role-based dashboards and personal layouts

**Example.** Ayesha works in Accounts and Property Transfers. Her Accounts role surfaces four pending requests and her Transfers role surfaces three. Two of those requests appear in both lists. Her combined pending-work total is five distinct requests. She can move pending work above collections and hide a chart without changing another employee’s dashboard.

| Check | Expected result |
|---|---|
| A technician and an accounts administrator open their work dashboards. | Each sees relevant authorized work and actions. The technician’s assignment alone grants no access to financial information. |
| Two roles give Ayesha access to the same work item. | The combined list shows the item once. If the roles authorize different actions, apply D109–D110 before displaying actions. |
| Ayesha hides an authorized widget, then restores it. | Other users’ layouts remain unchanged. Hiding the widget does not close cases, remove tasks or change account permissions. |
| The society super admin removes Export permission but retains View. | After the fresh sign-in required under D111, the authorized information remains visible. Restoring a widget cannot restore the Export action. |
| A module is disabled or the account loses access to the widget’s data. | The affected widget and its data disappear from the dashboard and restore options. A previously saved layout cannot override the current access rules. |
| A society has one active department and an employee has several roles. | The employee still has one combined dashboard. Redundant department selectors and comparisons remain hidden under D196. |

### Module 04 · Round 3 · Cross-device layouts, new widgets and critical alerts

**Example.** Ayesha puts Pending approvals above Collections and hides the Alerts widget on her office computer. When she opens the same work account on her phone, the dashboard adapts to the smaller screen and preserves her choices. A new role adds a Work orders widget at the bottom. A critical water supply alert addressed to her appears in a separate banner.

| Check | Expected result |
|---|---|
| Ayesha rearranges widgets on desktop and opens the same account on a phone. | The phone uses the same order and visibility at its own screen width. Switching back to desktop preserves those choices. |
| Another employee signs in on the same computer. | The dashboard loads that employee’s own preferences. Ayesha’s preferences remain unchanged. |
| A new role grants access to Work orders and to Collections, which is already available. | Work orders appears at the bottom. Collections keeps its existing position or hidden state. No duplicate is added. |
| Ayesha has hidden Alerts and receives a critical alert intended for her. | A prominent banner appears independently of the hidden widget on both mobile and desktop. The widget stays hidden. |
| A critical alert is limited to another society or to recipients that exclude Ayesha. | The banner does not expose its contents to Ayesha. |
| An employee’s permission to view a widget is revoked. | The account’s saved layout cannot restore that widget on another device. Apply D111 and D199. |

### Module 04 · Round 4 · Society statistics and occupancy

The society super admin dashboard covers ten property topics and nine membership, account and employee statistics. The development topic contains two separate progress measures under D208. The exact layout and the indicators initially visible together remain open.

#### Property statistics · D203

| No. | Indicator | Counting guidance |
|---|---|---|
| 1 | Total registered properties | Count distinct properties in the society register. Avoid double-counting a house through its portion records. |
| 2 | Vacant plots | Distinguish vacant land from a completed building without occupants. |
| 3 | Properties under construction | Use the construction status of the property. |
| 4 | Completed but unoccupied properties | Distinguish completed vacant buildings from plots and ongoing construction. |
| 5 | Occupied residential properties | Count each occupied house once, including partially occupied houses. Show the partially occupied subset separately under D207. |
| 6 | Commercial properties | Track commercial classification separately from construction and occupancy. |
| 7 | Rented properties | Count a rented property once even when it has multiple rental agreements. |
| 8 | Properties awaiting possession | Use possession records rather than inferring handover from occupancy. |
| 9 | Overall residential occupancy | Show occupied houses as a percentage of all registered residential properties, including vacant plots, under D206. |
| 10 | Development progress | Show weighted infrastructure development and the percentage of buildable properties completed under D208–D217. |

A property can qualify for several indicators. For example, a rented, occupied house contributes to both figures and only once to the property total. Adding the individual indicator counts would overstate the total.

#### Membership, accounts and employees · D204

| No. | Indicator | Counting guidance |
|---|---|---|
| 1 | Total registered property owners | Count distinct registered owners, including co-owners, once across holdings under D35–D46. |
| 2 | Active owner accounts | Count active owner logins independently of how many properties each manages. |
| 3 | Owners without login accounts | Distinguish owners with no issued owner account from owners whose login has been suspended. |
| 4 | Registered family member accounts | Count one account linked to multiple properties once under D69. |
| 5 | Active renter accounts | Count active renter logins. Access may start before a tenancy or continue after physical departure under D85 and D133. |
| 6 | Active rental agreements | Use tenancy records independently of login status or the presence of an optional agreement upload under D71. |
| 7 | Suspended accounts | Use account suspension status. A temporary restriction on a single property does not necessarily suspend the entire account. |
| 8 | Total employees | Use employee records, counting each person once regardless of department assignments. |
| 9 | Active administrative and staff accounts | Count active work accounts once across roles. Include an active society super admin account even where D98 exempts it from an employee link. |

**Population limitation.** Under D52, a family account may belong to someone who lives elsewhere. Under D79, a tenancy records only its primary renter. The selected account indicators cannot establish the number of people living in the society.

#### Occupancy example and acceptance checks · D205

A single registered house has three separately recorded portions. The owner occupies the ground floor, a renter occupies the first floor and the basement is vacant.

| View | Result |
|---|---|
| Property | One occupied house, flagged as partially occupied under D207. |
| Portion | Two occupied portions out of three, or 66.7% in this example. |
| Rental | One rented property. Neither the owner’s occupation nor the empty basement adds a second rental. |

| Check | Expected result |
|---|---|
| The basement becomes occupied by a second renter under a separate agreement. | The occupied house count stays at one. All three portions are occupied, so the partial occupancy flag clears. There is one rented property and two active agreements if both agreements are active. |
| A single person with an active owner login owns three properties. | Count one registered owner and one active owner account. The properties remain separate records. |
| A renter’s login is active before the recorded start date. | The login contributes to the active renter account count. The login alone cannot establish physical occupancy. |
| An employee works in three departments and holds two roles on one work account. | Count one employee and one active work account. |

### Module 04 · Round 5 · Residential occupancy and development indicators

#### Residential occupancy · D206–D207

**Overall residential occupancy = 100 × distinct occupied houses ÷ all registered residential properties.**

Count each property once. A house with one or more occupied portions contributes one occupied house. If at least one other portion is vacant, flag the house as partially occupied. Report occupied portions separately under D205. An active account or rental agreement alone cannot establish occupancy.

The following figures illustrate the calculation for a hypothetical society.

| Residential property status | Registered properties | Occupied houses | Flagged as partially occupied |
|---|---:|---:|---:|
| Vacant plots | 300 | 0 | 0 |
| Under construction and unoccupied | 100 | 0 | 0 |
| Completed and unoccupied | 120 | 0 | 0 |
| Fully occupied | 440 | 440 | 0 |
| Partially occupied | 40 | 40 | 40 |
| **Total** | **1,000** | **480** | **40** |

The dashboard shows **48% residential occupancy**. The 480 occupied houses include all 40 partially occupied houses. If one of those 40 houses becomes fully occupied, the occupied total stays at 480 and the partial count falls to 39. If its last occupied portion instead becomes vacant, the occupied total falls to 479 and occupancy falls to 47.9%.

#### Development progress · D208

Show **infrastructure development** and **property construction progress** as two independent percentages. For example, a completed road can serve vacant plots. Completion of the road alone cannot change those plots into completed buildings. The residential occupancy percentage also remains independent of both progress measures.

### Module 04 · Round 6 · Measuring infrastructure and property construction

#### Infrastructure development · D209–D210

**Infrastructure development = sum of (weight × reported completion percentage) ÷ sum of weights with reported progress.**

Use the same set of reporting categories in both sums. See Round 8 for how missing data affects the calculation.

The nine category names below are confirmed. The weights and completion figures illustrate one possible configuration. They are neither prescribed defaults nor measurements of FOECHS.

| Infrastructure category | Example weight | Example completion | Contribution in percentage points |
|---|---:|---:|---:|
| Roads and streets | 25% | 90% | 22.5 |
| Sewerage system | 15% | 80% | 12 |
| Rainwater and stormwater drainage | 10% | 70% | 7 |
| Electricity distribution | 15% | 80% | 12 |
| Gas supply | 10% | 50% | 5 |
| Streetlights | 5% | 80% | 4 |
| Parks and greenbelts | 5% | 60% | 3 |
| Boundary walls and entrance gates | 10% | 80% | 8 |
| Public buildings and community facilities | 5% | 30% | 1.5 |
| **Total** | **100%** | — | **75** |

In this example, roads and streets contribute 22.5 percentage points to **75% infrastructure development**. If road completion rises from 90% to 100% and everything else stays the same, the result rises to **77.5%**. Water supply remains a separate service in Module 30 and contributes no weight to this measure.

#### Property construction progress · D211

**Property construction progress = 100 × completed registered buildable properties ÷ all registered buildable properties.**

A property contributes to the numerator once it meets either completion condition in D214. A building under construction contributes no partial credit. Dividing a house into portions does not change the property count.

For illustration, assume the 1,000 residential properties in Round 5 are all buildable and form the entire buildable register for this example. All 480 occupied houses are complete, alongside 120 completed but unoccupied houses. The remaining 100 properties under construction and 300 vacant plots are also buildable.

| Measure | Calculation | Example result |
|---|---|---:|
| Infrastructure development | Sum of the nine weighted contributions | 75% |
| Property construction progress | (480 + 120) ÷ 1,000 × 100 | 60% |
| Overall residential occupancy | 480 ÷ 1,000 × 100 | 48% |

If a vacant completed house becomes occupied, occupancy rises to 48.1% while construction stays at 60%. If an unfinished property instead reaches completion and remains empty, construction rises to 60.1% while occupancy stays at 48%. The two measures use different eligibility rules even when the denominator happens to be equal.

### Module 04 · Round 7 · Progress data and completion verification

#### Infrastructure weights and progress updates · D212–D213

Only the Society Super Admin can set or change the weights used in their society’s infrastructure calculation. A category’s weight determines how much it contributes to the overall result. Its completion percentage records how much work is complete. Updating one leaves the other unchanged.

Each of the nine categories has its own choice of manual entry or automatic calculation. For example, a society could enter progress on parks manually and calculate road progress automatically from completed and planned road lengths. If 9 of 10 planned kilometres are complete, the example road figure is 90%. With a 25% share of the total weight, this contributes 22.5 percentage points. The example illustrates a possible calculation. The exact data sources for automatic updates remain open.

#### Property completion for dashboard statistics · D214

For each registered buildable property, check whether an authorized administrator has confirmed completion or a completion certificate has been issued. Count distinct properties that meet either condition. A manual confirmation changes the construction statistic without implying a certificate was issued.

| Administrator confirmed completion | Certificate issued | Contribution to completed property count |
|---|---|---:|
| No | No | 0 |
| Yes | No | 1 |
| No | Yes | 1 |
| Yes | Yes | 1 |

**Example.** Start with 600 completed properties out of 1,000 buildable properties. An authorized administrator confirms completion of one more property. Construction progress rises from 60% to 60.1%. A certificate issued later for that same property leaves the count at 601 and progress at 60.1%. A certificate issued first followed by manual confirmation gives the same result. Neither event changes recorded occupancy.

### Module 04 · Round 8 · Weight validation, missing data and buildable properties

#### Configured weights · D215

The nine category weights must total exactly 100% before the configuration can take effect. Individual weights may be zero. For example, if the Society Super Admin reduces a weight from 10% to 0%, the other categories must absorb the remaining 10 percentage points. A configuration totaling 99% or 101% fails validation.

#### Missing infrastructure progress · D216

A missing reading leaves the configured weights unchanged. Calculate the weighted average using only categories with positive weight and a reported value. Display an **Incomplete data** warning beside the result whenever a category with positive weight lacks a reading. A category with zero weight has no effect on the result and cannot trigger the warning by itself.

The example uses the Round 6 weights. Roads and streets have a 25% weight. The remaining categories contribute 52.5 percentage points and together account for 75% of the configured weight.

| Roads and streets reading | Weight with data | Infrastructure progress | Warning |
|---|---:|---:|---|
| 90% complete | 100% | 75% | None |
| Missing | 75% | 70% | Incomplete data |
| 0% complete | 100% | 52.5% | None |

With the road reading missing, dividing 52.5 by 0.75 gives 70%. A reported zero keeps roads in the calculation. This distinction applies to both manual and automatic updates.

**Display recommendation for an empty result.** If every category with positive weight lacks data, the denominator is zero. Show “Progress unavailable” with the incomplete data warning until a reading is available. The wording is a suggestion.

#### Buildable property register · D217

Start with all distinct registered properties. Remove roads, parks and designated public spaces before counting either completed properties or total buildable properties. A property meeting several exclusions is removed once. Both residential and commercial properties qualify unless an exclusion applies. Vacant buildable plots remain in the denominator. The completion conditions in D214 still apply.

For example, a register of 1,050 properties includes 20 roads, 10 parks and 20 other designated public spaces. With 600 completed properties among the remaining 1,000, construction progress is **60%**. Roads and parks still contribute to the infrastructure measure when they carry positive weights and have reported progress. Their exclusion applies only to the property construction calculation.

### Module 04 · Round 9 · Financial dashboard

The Society Super Admin can access all 20 indicator groups below when the relevant modules are enabled. The collection percentage group contains two rates under D221. The selection defines which figures are available. Widget placement and initial visibility remain open. Apply the permissions and layout rules in D197–D202 to other work accounts.

#### Billing and recovery · D218

| No. | Indicator | What it shows |
|---:|---|---|
| 1 | Total amount billed | Value of bills issued during the selected period. |
| 2 | Total payments received | Verified collections for the selected period, including payments on older bills. See D222. |
| 3 | Current outstanding dues | Unpaid amounts, including amounts still within their payment deadline. See D226 for the ten breakdowns. |
| 4 | Overdue payments and arrears | The unpaid portion past its payment deadline. This is a subset of outstanding dues. |
| 5 | Collection percentages | Show both current billing recovery and total collections relative to billing under D221. |
| 6 | Number of properties with outstanding dues | Count each affected property once even if it has several unpaid bills. |
| 7 | Current month collections versus previous month | Compare verified collections over equivalent elapsed days under D224–D225. |
| 8 | Collections by charge category | Break down collections by the charge categories the payments cover. |
| 9 | Pending payment verifications | Display the pending amount separately alongside the verification queue under D222. |
| 10 | Active installment and recovery cases | Open installment arrangements and recovery cases. |

#### Accounting and financial statistics · D219

| No. | Indicator | What it shows |
|---:|---|---|
| 1 | Total income | Income recorded for the selected period. |
| 2 | Total expenses | Expenses recorded for the selected period. |
| 3 | Surplus or deficit | The difference between income and expenses for the same period. |
| 4 | Cash in hand | Cash held by the society on the applicable balance date. |
| 5 | Bank account balances | Balances held in the society’s bank accounts on the applicable balance date. |
| 6 | Outstanding payments to vendors | Amounts the society still owes vendors. |
| 7 | Budget versus actual expenditure | Compare budgeted and actual spending for the corresponding period. |
| 8 | Pending financial approvals | Financial items awaiting an approval decision. |
| 9 | Income and expense trends | How income and expenses change over time. |
| 10 | Department-wise expenditure | Spending attributed to each department. |

#### Reporting period · D220

Financial activity opens on the **current calendar month**. A user can select a different reporting period using date filters. For example, selecting November shows bills issued and verified collections attributed to November. A payment received in November can settle an October bill, so the two figures can relate to different bills.

Balances describe a position on a particular date. An unpaid October bill can still contribute to outstanding dues at the end of November. Under D223, a report for November shows outstanding dues, cash in hand, bank balances and vendor liabilities as of 30 November.

### Module 04 · Round 10 · Collection rates, verified payments and historical balances

#### Two collection rates · D221

Both rates use the value of bills issued in the selected period. For a custom date range, “current billing” means bills issued within that range.

| Dashboard label | Calculation |
|---|---|
| Current billing recovery | 100 × verified collections attributed to the period and applied to bills issued in that period ÷ amount billed in the period |
| Total collections relative to billing | 100 × all verified collections attributed to the period, including recovery of earlier bills, ÷ amount billed in the period |

When one payment covers several bills, use only the share applied to current bills in the first calculation. Count the full verified payment once in the second calculation.

Suppose November bills total PKR 100,000. By the end of November the society collects PKR 80,000 against those bills and PKR 30,000 against older bills. All payments in this example are verified.

| Question | Example result |
|---|---:|
| How much of November’s billing was paid by the end of November? | PKR 80,000 ÷ PKR 100,000 = 80% |
| How much did the society collect in November across all bills? | PKR 110,000 |
| How do all November collections compare with November billing? | PKR 110,000 ÷ PKR 100,000 = 110% |

The dashboard shows **80% current billing recovery** and **110% total collections relative to billing**. The second rate can exceed 100% when older dues are collected. In this example PKR 20,000 of November billing remains unpaid.

**Display recommendation.** If billing for the period is zero, show “No bills issued” for both rates and retain the verified collection amount. A percentage cannot be calculated against a zero denominator.

#### Verified and pending amounts · D222

Suppose another PKR 5,000 payment is awaiting verification. The dashboard shows PKR 110,000 collected and PKR 5,000 pending. The rates remain 80% and 110%. Once verified, count the payment once in the period containing its actual payment date under D224.

#### Historical balances · D223

For a past date range, use the balance at the end of its last day for outstanding dues, cash in hand, bank account balances and vendor liabilities. Include opening balances and all changes effective through that date. A change effective after the cutoff belongs to a later period.

| Example | Expected result |
|---|---|
| An October bill remains unpaid on 30 November. | Its unpaid amount appears in outstanding dues for November. |
| A vendor is owed PKR 40,000 on 30 November and receives PKR 15,000 on 2 December. | The November report still shows PKR 40,000 due to that vendor. |
| A report covers 10–20 November. | Each of the four balances is measured at the end of 20 November, including amounts carried forward from before 10 November. |

### Module 04 · Round 11 · Payment dates, monthly comparisons and outstanding dues

#### Payments verified after month-end · D224

The actual payment date determines the reporting period once verification succeeds. Until then, show the amount separately as pending under D222. When verification occurs later, recalculate affected historical totals, collection rates, comparisons and balances using the actual payment date. The same payment cannot increase collections again in the verification month.

In this standalone example, a resident pays a PKR 10,000 November bill in full on 30 November. The accounts team verifies it on 2 December. There are no other transactions in the example.

| Dashboard figure | Before verification | After verification |
|---|---:|---:|
| Amount awaiting verification | PKR 10,000 | PKR 0 |
| Verified November collections | PKR 0 | PKR 10,000 |
| November dues as of 30 November | PKR 10,000 | PKR 0 |
| December collections from this payment | PKR 0 | PKR 0 |

A payment actually made on 2 December against the same November bill would instead count as a December collection. The bill would still be outstanding at the end of November. This preserves the historical cutoff in D223.

#### Equivalent elapsed days · D225

On 15 December the comparison covers 1–15 December and 1–15 November, inclusive. The 30 November payment above contributes to the full November report but falls outside both comparison windows. A payment made on 12 November and verified in December updates the 1–15 November figure.

**Recommendation for unequal month lengths.** When the previous month has fewer days than have elapsed in the current month, use the last day shared by both periods for this comparison and label the dates. For example, on 30 March following a 28-day February, compare 1–28 March with 1–28 February. The full March activity total still includes 29–30 March. This edge case is a proposal.

#### Outstanding dues · D226

| No. | Breakdown | Purpose |
|---:|---|---|
| 1 | Geographical area | Group unpaid amounts by the levels configured under D232, such as phase, sector, block and street. |
| 2 | Individual property | Show the unpaid amount linked to each property. |
| 3 | Property owner | Review balances by owner across their properties. |
| 4 | Property category and size | Compare property classifications and sizes. |
| 5 | Charge or bill category | Identify which charges contribute to the unpaid amount. |
| 6 | Overdue duration | Group overdue amounts by days past due, with 30, 60 and 90 days as example thresholds. |
| 7 | Outstanding amount range | Group balances into monetary ranges. |
| 8 | Installment and recovery status | Review balances by installment arrangement and recovery stage. |
| 9 | Occupied and unoccupied properties | Compare balances by property occupancy. A partially occupied house counts as occupied under D207. |
| 10 | Highest outstanding balances | Rank the largest outstanding amounts first. |

All ten views describe the same outstanding dues. A balance can appear under its property, owner and charge category without increasing the total. For example, one property with PKR 6,000 in overdue maintenance charges and PKR 4,000 in water charges still within the deadline has PKR 10,000 outstanding, PKR 6,000 overdue and one property with dues. Exact aging bands, monetary ranges and allocation of jointly owned balances remain open for the billing and recovery modules.

### Module 04 · Round 12 · Operational dashboard

#### Application and approval queues · D227

1. Membership and ownership applications
2. Property transfers and inheritance cases
3. Plot allotment and possession applications
4. NDC, NOC and certificate requests
5. Building plan and construction approvals
6. Utility connection applications
7. Financial approvals
8. Employee leave and HR approvals
9. Procurement and purchase approvals arising from purchase orders under the existing expenditure controls in D268 and D276
10. All other pending applications across enabled modules

These views use the existing departmental queues under D174. A financial approval also shown in the financial dashboard represents one approval. Use D198 for combined totals. The last category covers remaining applications from enabled modules.

#### Complaint and maintenance indicators · D228

1. Total complaints received
2. Open and unresolved complaints
3. Unassigned complaints and work orders
4. Complaints currently in progress
5. Overdue complaints
6. Resolved complaints
7. Average resolution time
8. Department-wise complaint distribution
9. Complaint categories and recurring issues
10. Employee-wise workload and resolution performance

An in-progress complaint can also be overdue. The open complaint total counts it once. Apply D196 for a society with a single department and D183 for active workload. Under D121 and D139, closing a request because a resident lost access does not establish a completed repair.

#### Opening the underlying records · D229

Selecting a statistic takes the user directly to the corresponding module with the filters that produced the figure. Only authorized actions are available under D107–D108 and D197.

| Check | Expected result |
|---|---|
| A dashboard shows 12 overdue complaints for a selected block. | With unchanged records, selecting the count opens those 12 complaints with the block and overdue filters applied. |
| An administrator can view complaints but lacks reassignment permission. | The matching list opens without reassignment controls. The dashboard confers no additional permission. |
| A user has two roles covering the same approval. | The combined count includes that approval once and opens the same underlying record. |

**Module 04 complete for implementation planning.** Use the relevant operational modules to define detailed status and timing rules. Treat remaining layout choices as implementation defaults.

### Module 05 · Land and Master Plan

#### Confirmed scope · D230–D232

| Area | Required behaviour |
|---|---|
| Original land records | Store Mouza, Khasra and Khewat information with acquisition details, ownership history, disputes and documents. Keep the original land record accessible as developed properties are registered. |
| Interactive map | Show boundaries and status colours. Selecting a mapped property opens its permitted details in the registry. |
| Official master plans | Allow authorized staff to upload and view the original plans alongside the interactive map. |
| Address hierarchy | Each society selects and orders its geographical levels. Apply the same structure throughout that society’s interface and API. |

For example, one society could use Phase → Sector → Block → Street → Property and another could use Block → Street → Property. The second society can register properties without placeholder phases or sectors. Neither example prescribes the FOECHS configuration.

#### Implementation defaults and acceptance checks

The following defaults are proposed for implementation. Keep a stable identity for each parcel and property, allow links between multiple parcels and multiple properties, retain previous plan uploads, and preserve existing links when a location is renamed. Use existing module permissions for land records and documents. Map access alone grants no additional access to ownership or dispute files.

| Check | Expected result |
|---|---|
| Two societies configure different address levels. | Each registry, map and dues breakdown uses only its own society’s configured levels. |
| An authorized user selects an outlined plot. | Its property details open for the correct society, and the uploaded official plan remains available separately. |
| A developed plot links to original land records. | An authorized administrator can trace it to the associated land, acquisition and ownership records. |

**Module 05 complete for implementation planning.**

### Module 06 · Property Registry

#### Buildings, units and billing · D233

Register buildings and their units within the society’s chosen address hierarchy under D232. Link each flat, office, shop or portion to the parent building. A unit can have its own owner, an active tenancy and separate charges. A single owner can hold several units under one membership number per society under D46.

For example, two flats in a building can have different owners. Renting one flat does not give its renter access to the other flat’s bills. The renter can see and pay only assigned charges under D83–D84. Separate billing does not turn a rented portion into an independently owned property. A house with one occupied portion out of three remains one partially occupied house and one occupied portion out of three under D205–D207.

#### Subdivision and amalgamation · D234

Keep the full chain of original and resulting properties, including links back to earlier records. A subdivision can produce several new properties. An amalgamation can combine multiple properties. Preserve the history even when the same land undergoes several changes.

**Example.** Plot 14 splits into 14A and 14B. Later, 14B merges with 15 to form 16. From 16, an administrator can trace both 15 and 14B and continue to 14. The separate record for 14A remains intact.

#### Property entry and migration · D235

Allow authorized staff to enter properties individually or import them from Excel. Validate address levels against the current society’s configuration and distinguish units within the same building. Check potential duplicates against existing records in that society and other rows in the upload.

**Proposed implementation defaults.** Preview valid rows, validation errors and potential duplicates before import. Flag uncertain matches for review and avoid silently overwriting records. Keep former property records available in history and exclude retired predecessors from present-day property counts.

| Acceptance check | Expected result |
|---|---|
| Two flats share a building but have different owners. | Each flat has its own bills and access permissions. |
| An administrator opens a property formed by a merger. | Both predecessors and the earlier subdivision history remain traceable. |
| An Excel row repeats a property already in the register or another row in the upload. | The import flags the match. A matching reference from a different society does not trigger a duplicate. |

**Module 06 complete for implementation planning.**

### Module 07 · Membership and Ownership

#### Confirmed scope · D236–D238

| Record | Behaviour |
|---|---|
| Individual or joint holder | Keep each owner’s identity and ownership share. For a joint holding, administration selects one primary owner. Other co-owners receive no portal access to that property under D39. |
| Company or organization | Record the entity as the owner and link its authorized representatives. A representative’s personal holdings remain separate from the entity’s holdings. |
| Membership | Issue the number on formal approval, including when the member owns no property. Follow the society’s numbering format and manual override rules under D49. |
| Identity check | Check CNIC, NICOP or passport for individuals and registration number for an organization. Apply duplicate detection within each society. |
| Owner login | The office issues credentials separately after owner registration. Membership approval alone confers no property access. |

#### Implementation defaults and acceptance checks

Keep ownership shares, nominees and ownership history linked to the relevant holding. As a proposed default, flag conflicting identifiers for staff review before creating or merging records. Use the same check when linking owners from an imported property file.

| Check | Expected result |
|---|---|
| A person receives formal membership approval before acquiring a plot. | The society issues a membership number. The person has no property access from that approval alone. |
| The same member acquires two units. | Both units link to the existing membership. The property switcher follows D35–D39. |
| An officer enters an identifier already recorded in the society. | The office sees a potential duplicate before creating a second record. Matching does not expose another society’s records. |
| A company changes its authorized representative. | The registered company remains the owner. Changing the representative alone does not create a property transfer. |

**Module 07 complete for implementation planning.**

### Module 08 · Booking, Files and Allotment

#### Confirmed scope · D239–D241

| Stage | Required behaviour |
|---|---|
| Booking | Apply a configurable payment plan template and allow changes for the individual booking. Track the down payment, installments and late charges. |
| File before allotment | Record the holder and payments without requiring a plot number. A transfer changes the current holder while retaining the complete chain of holders and payments. |
| Plot allotment | Allow authorized staff to assign a plot manually or record the result of a ballot conducted outside the platform. Link the assigned plot to its original file and preserve the file history. |

**Example.** A holder makes a down payment and two installments, then transfers the file before a plot is assigned. The next holder pays another installment. When the office records an external ballot result, the linked file shows both holders and all four payments with their original dates and payers.

#### Proposed implementation defaults and acceptance checks

Use a stable file reference independent of the eventual plot number. Preview external results before committing them, flag unmatched file references and conflicting plot assignments, and prevent a repeated import from duplicating an allotment. Keep a copy of the agreed payment schedule for each booking.

| Check | Expected result |
|---|---|
| Two bookings start from the same template. Staff change one installment date for the second booking. | The first booking and the shared template keep their original dates. |
| An unallocated file changes hands. | The new holder is recorded without a plot number. Historical payments remain attributed to their original payers. |
| The office records an external ballot result. | The specified file and plot are linked without a draw inside the system. Possession remains a separate step. |

**Module 08 complete for implementation planning.**

### Module 09 · Possession

#### Application and handover · D242–D243

1. The owner submits a possession application for an allotted property.
2. The society routes the application through its configured approvals and checks the applicable financial clearance requirements.
3. Staff schedule the demarcation appointment and record the physically measured area alongside the allotted area.
4. The system calculates any area adjustment under D244. An authorized approver reviews the proposed charge or refund before it can be posted.
5. Staff confirm the society’s applicable clearance conditions before granting possession, record physical handover and issue the possession letter.

The dashboard uses the possession record for properties awaiting handover under D203. An allotment, an appointment or an occupied property alone cannot establish physical handover.

#### Area adjustments · D244

Compare both areas in the same unit. Use the configured rate for the applicable adjustment. The following amounts are illustrative.

| Allotted area | Measured area | Example rate | Result |
|---|---|---|---|
| 2,000 sq ft | 2,020 sq ft | PKR 500 per sq ft | PKR 10,000 proposed charge, pending approval |
| 2,000 sq ft | 1,980 sq ft | PKR 500 per sq ft | PKR 10,000 proposed refund, pending approval |
| 2,000 sq ft | 2,000 sq ft | PKR 500 per sq ft | No area adjustment |

**Proposed implementation defaults.** Keep the measurement, rate used and approval decision together. If the measurement changes before posting, recalculate and resubmit any revised amount for approval. Link each approved adjustment to its possession case to prevent duplicate posting.

**Acceptance checks.** A society’s clearance settings affect only that society. An unmet required condition prevents handover. Calculating an adjustment alone creates no posted charge or refund.

**Module 09 complete for implementation planning.**

### Module 10 · Transfers and Inheritance

#### Sales, gifts, partial interests and file transfers · D245

1. Open a transfer application identifying the parties and the property, share or file being transferred. A file can be transferred before a plot is assigned under D239.
2. Verify the supporting documents, obtain the No Dues Certificate through Module 11, record the transfer fees and schedule the required appointments.
3. Route the case for approval. On completion, update the affected ownership records, preserve the history and issue the transfer letter.

For a partial transfer, retain unaffected shares. A change to one share alone does not establish a full sale. Use D36–D39 to determine primary owner access. File transfers preserve the history of holders and payments.

#### Inheritance · D246

Administration uses the submitted succession documents to record every verified heir and their respective share of the deceased owner’s interest. Route the case for approval. Recording a death deactivates the deceased owner’s login under D127. Ownership changes only when the inheritance transfer is completed.

During the pending period, apply D128–D130 and D133–D135 to family and renter access. At completion, retain the recorded shares of all heirs. Where ownership is joint, administration selects the primary owner. Suspend family access to the inherited property until confirmation and transfer continuing tenancies under D131–D132. Preserve entry restrictions for a renter already confirmed to have vacated.

#### Completed sale · D247

| Item | Result |
|---|---|
| Pending property-related application | Continue the application under the buyer with its existing status and history. |
| Seller’s future personal booking linked to the sold property | Cancel the booking and apply the relevant refund policy. A cancellation does not guarantee a full refund. |
| Seller and family access | Apply D124–D125 to the sold property. Preserve access to other eligible holdings. |
| Continuing renter | Transfer the active tenancy to the incoming owner under D126, preserving the password and history while updating the login ID. |

**Acceptance example.** The seller has a pending building plan application for the sold property, a future hall booking linked to it and a booking under another property. On completion, the buyer receives the pending application. Only the first booking is cancelled, subject to its refund policy. A renter who remains at the sold property keeps access.

**Module 10 complete for implementation planning.**

### Module 11 · NDC, NOC and Certificates

#### Certificate catalogue · D248

| Built-in type | Connection to other records |
|---|---|
| No Dues Certificate (NDC) | Link the clearance to the relevant property or file and the transfer application under D245 where applicable. |
| No Objection Certificate (NOC) | Record the purpose and the required departmental clearances. |
| Ownership certificate | Reference the registered ownership of the relevant property or unit. |
| Residence certificate | Reference the resident and the relevant property or portion. |
| Possession certificate | Link to the recorded handover under D242. Issuing a certificate does not perform a second handover. |

Each society can add custom certificate types alongside the five built-in types.

#### Application and approval · D249

Applicants may apply online. Authorized staff can also record an application received at the office. Both routes follow the applicable certificate type’s document requirements, fees, departmental clearances, approval steps and validity period. Apply the existing rule for changes to pending applications under D32. Show pending requests in the dashboard queue under D227.

#### Issuance and verification · D250

Issue a downloadable PDF with a unique reference number and a QR code leading to online verification. Check the current issuance record so a previously downloaded or printed copy reflects subsequent revocation when scanned. A document past its validity period must not appear currently valid.

**Proposed implementation defaults.** Use a verification page within the issuing society’s platform path under D24. Show the issuing society, certificate type, reference, relevant dates and current status. Keep identity numbers, financial details, attachments and the full PDF off the verification page. Retain the original issuance and revocation history.

| Acceptance check | Expected result |
|---|---|
| Two applications for the same certificate type arrive online and at the office under the same rules. | Both require the same configured documents, fees, clearances and approvals. |
| A previously issued PDF is scanned after revocation. | Online verification shows the revoked status. |
| A reference has no matching record in the issuing society. | Verification returns no valid match without exposing another society’s records. |

**Module 11 complete for implementation planning.**

### Module 12 · Construction and Building Control

#### Building plans and construction permission · D251

1. The applicant submits the property reference, drawings and supporting documents online.
2. Authorized staff scrutinize the submission, request revisions where needed and review the revised drawings.
3. Staff record fees and security deposits separately. Once the applicable requirements and approvals are complete, the office issues the approval letter for the approved plan.

#### Inspection and completion · D252

Each society can configure construction stages and schedule inspections against the property and stage. Inspectors attach site photographs and reports. The office can issue a completion certificate through Module 11. Under D214, an authorized completion confirmation followed by a certificate counts the property once. Plan approval alone does not make a property complete.

#### Violations and unauthorized construction · D253

Staff can record an unauthorized building activity against a property even when no approved plan exists. Track photographic evidence, notices, configurable fines, stop-work orders, appeals, decisions and final resolution. Preserve the distinction between a violation being resolved and construction being completed.

**Proposed implementation defaults.** Retain prior drawings and review comments when a revision arrives. Link each approval letter to the exact drawing revision approved. Use the society’s configured permissions for enforcement decisions and retain the original decision alongside an appeal outcome.

| Acceptance check | Expected result |
|---|---|
| An applicant revises a drawing after scrutiny. | The reviewer can identify the drawing under review and the one referenced by the approval letter. |
| Two inspections occur at the same stage. | The record shows the photographs and report for each visit. |
| A property already counted as complete receives its completion certificate. | Its certificate becomes available without increasing the completed property total again. |
| Staff identify construction without a plan application. | They can open a violation case against the property and track it through appeal and resolution. |

**Module 12 complete for implementation planning.**

### Module 13 · Residents and Households

Under D254, the sole or primary owner can optionally register residents of their household without issuing credentials. The owner can record emergency contacts for those residents. Neither a resident record nor an emergency contact grants portal access, gate permissions or financial rights. Family accounts remain a separate option under D52–D69. A family account can belong to a person living elsewhere.

The owner household register does not extend to a renter’s family. D79–D80 continue to limit each tenancy to the primary renter.

**Acceptance check.** An owner records a child and an emergency contact without issuing a login. The record appears in the owner’s household. The family account count remains unchanged.

### Module 14 · Rental and Occupancy

#### Actual occupancy · D255

Owners update physical occupancy for a whole property or individual portions. Society administration can verify or correct those entries. Use the resulting occupancy records for the dashboard under D205–D207. Keep physical occupancy distinct from account permissions and tenancy status.

#### Rental scope · D256

Retain the rental start date, optional end date and optional agreement under D70–D71. A renter can see and pay only society charges assigned to their tenancy or portion. The system does not manage private rent payments between the owner and renter.

| Check | Expected result |
|---|---|
| A renter receives a login before moving in. | The login alone does not mark the property occupied. |
| The owner records one occupied portion and two vacant portions. | The dashboard counts one occupied house with a partial occupancy indicator and one of three portions occupied. |
| Administration corrects an occupancy entry to vacant. | The dashboard uses the corrected status. This change alone does not terminate a tenancy under D87. The confirmed departure rule during inheritance under D134 remains in force. |
| A renter owes private rent and an assigned society utility charge. | Only the society charge appears in the portal. Any unpaid society balance follows D90 when the owner ends the tenancy. |

**Modules 13 and 14 complete for implementation planning.**

### Module 15 · Vehicles and Parking

#### Vehicle registration and gate access · D257

An authorized resident selects the relevant property or tenancy and submits vehicle details and supporting documents. Administration reviews the submission. Only after approval can administration issue a sticker, QR pass or RFID tag. Track the credential and its renewal against the registration. The resident’s ability to submit independently under D62 and D82 does not grant immediate gate access.

#### Optional parking management · D258

The society can use vehicle registration without managing parking. When parking is enabled, staff can designate spaces, allocate them, manage visitor parking, record fees and track violations. Vehicle approval alone does not reserve a parking space. Apply the platform and society configuration rules in D06 and D16.

### Module 16 · Domestic Staff and Workers

Under D259, a resident sponsors a domestic worker such as a maid, driver, gardener or household guard. Record the worker’s CNIC and photograph for administrative verification. Police verification is optional. Record access cards, approved visiting times and entry and exit history. A worker may hold independent authorizations at different properties.

#### Access checks for Modules 15 and 16

| Situation | Expected result |
|---|---|
| A vehicle submission is awaiting review. | The pending submission grants no gate access. |
| A worker arrives outside their permitted hours. | The worker’s card does not authorize entry under that sponsorship at that time. |
| An owner terminates a tenancy. | Revoke vehicle and worker permissions linked to that tenancy under D89. Retain history and independent permissions at other properties. |
| Administration confirms a renter has vacated while inheritance is pending. | Suspend entry permissions even while the tenancy record and login remain active under D133–D134. |
| An owner removes a family member. | The owner chooses separately whether to retain or revoke each vehicle and worker registration under D137–D138. |

**Proposed implementation default.** Limit the gate screen to the identity and authorization details needed for the current check. Keep supporting documents in the authorized review workflow.

**Modules 15 and 16 complete for implementation planning.**

### Module 17 · Visitors and Gates

Under D260, residents can invite visitors in advance and issue QR or OTP passes. Support recurring visitors and deliveries. Guards check arrivals and record entry and exit at the gate. A walk-in visitor needs approval from the host resident before admission.

| Scenario | Required behaviour |
|---|---|
| A walk-in visitor arrives without an invitation. | Keep admission pending until the resident approves. Silence does not grant entry. |
| A renter’s tenancy ends or a family member loses access to a property. | Cancel the affected invitations and passes under D88 and D136. Preserve unrelated authorizations. |
| A renter has vacated during a pending inheritance case. | Enforce the suspension under D134 even if the renter’s login remains active. |
| A recurring visitor enters on separate visits. | Keep each visit’s entry and exit history distinct. |

### Module 18 · Security and Incidents

Under D261, staff schedule guard shifts, assign gates, maintain patrol checkpoints and record patrol activity. Authorized staff document incidents, attach evidence, maintain restrictions on people and vehicles, and track investigations through resolution.

**Proposed implementation defaults.** Check current restrictions when validating a pass. Flag conflicts for authorized security review. Keep incident evidence separate from the routine gate view. Link a gate-related incident to its visit record where available.

### Module 19 · Emergency Telephone Directory

Under D262, residents, including family account holders and renters, can browse emergency contacts and select a number to call directly. Show the number as text so residents can also dial it from a different device.

**Scope check.** Selecting a contact opens the device’s calling function. The platform does not capture a location, send an SOS alert, open an incident, dispatch responders or track an emergency request. Security staff can still log incidents independently under D261. Personal emergency contacts under D254 remain separate from the society directory.

**Modules 17–19 complete for implementation planning.**

### Module 20 · Billing and Charges

Under D263, the society configures recurring and one-time charges. Automatic bill generation uses the applicable property size, category, recorded occupancy, geographical location and any individual exception. Apply the society’s location levels under D232 and the physical occupancy records under D255. A resident login alone does not establish occupancy.

**Proposed implementation defaults.** Retain the rate, effective date and applicable exception used for each bill. Prevent repeat runs from duplicating charges for the same property or unit and billing period, or for the same one-time event.

### Module 21 · Payments and Collections

Under D264, support cash, cheque, external bank transfers and external digital wallet transfers at launch. Staff verify payments manually. Bank and wallet payments take place outside the platform.

| Stage | Effect |
|---|---|
| Payment recorded, awaiting verification | Show the pending amount separately from verified collections under D222. |
| Staff verify a payment | Count it once using the actual payment date. Update the affected reporting period, balances and collection rates under D221–D225. |
| Renter views or pays a bill | Enforce the separate visibility and payer checks in D83–D84. |
| Owner ends a tenancy | Transfer only the outstanding assigned balance to the owner and preserve the payment history under D90. |

### Module 22 · Utilities

Under D265, society-operated utilities such as water use fixed charges. Where applicable, the society can configure different fixed amounts under D263. Generating the utility bill requires no consumption data. Private rent remains outside the system under D256.

#### Acceptance checks for Modules 20–22

| Scenario | Expected result |
|---|---|
| A property qualifies for a monthly maintenance charge and a one-time fee. | Both appear when due. The next month repeats only the recurring charge unless a new one-time event occurs. |
| A wallet transfer made on 30 November is verified on 2 December. | It remains pending until verification and then counts once in November. |
| A fixed water charge applies to an occupied portion. | The bill can be generated without a meter reading. The renter may pay it only when designated as payer. |

**Modules 20–22 complete for implementation planning.**

### Module 23 · Outstanding Dues and Recovery

Under D266, use the unpaid amount and payment deadline to drive reminders and configured late charges. Staff can issue recovery notices, record installment agreements, request penalty waivers and track each recovery case. Apply a waiver only after approval. Show the related balances and cases in the existing dashboard views under D218 and D226.

**Acceptance check.** A pending waiver leaves the amount due unchanged. If the approved waiver covers PKR 500 of penalties on a bill with PKR 10,000 principal and PKR 500 penalties, the amount due becomes PKR 10,000. The waiver does not count as a payment. When a tenancy ends, D90 transfers only the remaining balance to the owner.

### Module 24 · Accounting and Finance

Under D267, each society maintains its own chart of accounts, vouchers and ledgers. Every posted voucher must balance total debits and credits. Support income and expense entries, bank reconciliation, financial statements and financial year closing. Apply the manual verification rules in D264 and count a verified payment once under D222–D224.

**Proposed handling of a late verification after year-end.** Keep the actual payment date for collection reporting under D224. If that date falls in a closed financial year, flag the payment for authorized accounting review and retain the original closing statements. Link the resulting accounting adjustment to the payment so it cannot create a second collection. The exact closed-year adjustment procedure remains open for implementation.

### Module 25 · Budgeting

Under D268, maintain annual society and departmental budgets with project allocations. Route spending through the configured approval levels and financial limits under D31. Support budget revisions and show actual expenditure alongside the applicable budget under D219.

**Proposed implementation defaults.** Retain each budget revision with its effective date. Link a single expenditure to its department and project so that it contributes once to the society total. For example, a PKR 30,000 project expense charged to Engineering counts as PKR 30,000 in the society total even though both views show it.

| Acceptance check | Expected result |
|---|---|
| A voucher has unequal debit and credit totals. | It cannot be posted. |
| A verified payment is matched to a bank statement entry. | Reconciliation links the existing payment without creating a second receipt. |
| A department has a budget of PKR 100,000 and actual expenditure of PKR 30,000. | Its budget comparison shows PKR 70,000 remaining before any revision or further spending. |

**Modules 23–25 complete for implementation planning.**

### Module 26 · Complaints and Requests

Residents can submit and track tickets. Staff can record requests received at the office. Capture the category, location, priority and supporting photos. Route each ticket under D173–D184, track its deadline, escalate delays and provide status updates. Residents can reopen a ticket and rate their satisfaction with its resolution.

Use the existing dashboard indicators under D228. A primary owner change without a sale follows D42. Ending a tenancy or removing a family member closes that person’s affected tickets under D121 and D139. This type of closure does not establish that a repair was completed.

### Module 27 · Work Orders and Field Teams

Technicians and field teams have a dedicated mobile-friendly view within the consolidated work dashboard under D198. Schedule work orders, assign teams, capture materials used and costs, and attach photographs before and after the job. Supervisors verify completed work. Existing permissions determine who can assign, reassign and verify work.

### Module 28 · Infrastructure and Assets

The asset register covers roads, streetlights, pumps, equipment and other society infrastructure. Record each asset’s map location, QR identifier, purchase details, warranty, scheduled maintenance, repair history, costs and disposal.

#### Proposed workflow and acceptance checks across Modules 26–28

A resident reports a broken streetlight with a photo and location. The ticket routes to the responsible department. A technician opens the assigned work order, scans the streetlight’s QR code, records the replacement part and cost, and submits before and after photos. After supervisor verification, the repair appears in the asset history and the resident can review the outcome.

| Scenario | Expected result |
|---|---|
| A ticket requires two work orders. | The dashboard counts one complaint. Each work order has its own schedule, evidence and verification. |
| A resident reopens the ticket. | Retain earlier work, updates and repair costs without creating a duplicate complaint. |
| A linked ticket closes because the resident leaves. | Keep work already performed and flag unfinished work for supervisor review. The closure alone cannot verify the repair. |
| A repair is visible in both the work order and asset history. | Record the cost once and reference it from both views. |

**Modules 26–28 complete for implementation planning.**

### Module 29 · Sanitation and Waste

Under D272, staff plan garbage collection routes, schedule runs and assign vehicles and crews. Track missed pickups, resident complaints, street cleaning and sewerage maintenance. A missed pickup can be recorded against a specific scheduled run without changing the recurring route.

### Module 30 · Water Supply

Under D273, maintain water supply schedules for the areas configured under D232. Manage tube wells, pumps, maintenance, tanker requests and dispatch. Residents can report leaks and receive outage notifications for affected areas. Water operations remain separate from fixed utility charges under D265 and the infrastructure development percentage under D210.

### Module 31 · Parks and Shared Spaces

Under D274, record each park, playground, greenbelt or shared facility with its location and operating hours. Schedule gardening, maintenance and inspections, assign staff and track resident reports against the relevant space.

#### Proposed links and acceptance checks for Modules 29–31

Use existing tickets, work orders and asset records where the corresponding modules are enabled. Retain the source service and location when work is assigned.

| Scenario | Expected result |
|---|---|
| A resident reports a missed pickup. | Staff can trace the ticket to the affected route, scheduled run, vehicle and crew. |
| A pump fails and interrupts service to one area. | The repair links to the pump’s asset history. The affected area receives an outage notice. No meter reading is required. |
| A resident requests a tanker. | Staff can follow the request through dispatch without creating a duplicate request. |
| An inspection identifies damage to a playground. | The inspection and repair work order reference the same facility. The completed repair appears once in its maintenance history. |

**Modules 29–31 complete for implementation planning.**

### Module 32 · Human Resources and Payroll

Under D275, extend the permanent employee registry with recruitment, full employee profiles, attendance, shift schedules, leave and disciplinary records. Payroll covers salaries, allowances, deductions, overtime, advances, payslips and final settlements.

Disabling the optional module preserves basic employee records, work account links and effective employment end dates under D97–D99. Attendance cannot replace a department head’s own confirmation of return under D169.

### Module 33 · Procurement, Vendors and Inventory

Under D276, maintain vendor records, purchase orders and inventory balances and movements. This scope excludes separate purchase requisition, tender, quotation comparison and vendor payment workflows. Existing expenditure approval controls apply to purchase orders where configured. Show those approvals in the existing dashboard queue under D227. Accounting remains in Module 24.

### Module 34 · Projects and Development

| Project stage | Confirmed scope under D277 |
|---|---|
| Setup | Record contractors, the bill of quantities (BOQ), budget and milestones. |
| Execution | Track progress photographs, inspection findings and work quantities in measurement books. |
| Contractor billing | Record contractor bills and retention money against the project. |
| Completion | Issue and retain project completion certificates. |

**Proposed implementation links and checks.** Link project budgets to D268 and contractor bills to accounting under D267. Show billed amounts, amounts retained and payments separately. For example, a PKR 100,000 bill with PKR 5,000 retained leaves PKR 95,000 payable before any other adjustments. The retention remains traceable to the bill. A road project completion certificate does not count a house as complete under D214.

| Check | Expected result |
|---|---|
| The society does not enable advanced HR. | Employee records, work accounts and departmental assignments still function. |
| Staff create a purchase order for a registered vendor. | No tender or quotation comparison is required by the system. |
| A project contractor submits a bill. | The bill and its retention remain in the project record even though Module 33 has no contractor billing workflow. |

**Modules 32–34 complete for implementation planning.**

### Module 35 · Fleet and Transport

Record society-owned vehicles and machinery, their assignments, fuel use and maintenance under D278. For example, a sanitation supervisor can assign an existing collection vehicle to a crew. The same vehicle retains its fuel and maintenance history when reassigned. Resident vehicle passes remain in Module 15.

### Module 36 · Governance and Elections

Under D279, maintain the managing committee, office bearers and terms. Record ordinary meetings and annual general meetings with their agendas, minutes and resolutions. Keep the voter lists, nominations and reported results for each externally conducted election. The society conducts voting outside the platform.

### Module 37 · Legal Cases and Document Archive

Under D280, staff track legal cases and maintain a digital document archive. A case can reference related documents. Broader compliance management, regulatory approval workflows and expiry reminders are outside this module.

**Proposed implementation defaults.** Keep a case reference, subject, status and dated updates. Link related documents to the case so staff can retrieve them together. Retain previous committee terms and associated meeting records when office bearers change.

**Modules 35–37 complete for implementation planning.**

### Module 38 · Communication and Notifications

Under D281, provide an in-app notification centre and browser push for the responsive web release. Mobile push belongs to the later native app. The general notification channels exclude email, SMS and WhatsApp. Owner email verification, changes and password resets remain account functions under D45–D51.

| Existing workflow | Behaviour under the final channel choices |
|---|---|
| Acting appointment extends | Notify the Society Super Admin and both officers under D171. |
| No eligible employee for a task | Keep it in the department queue and notify the department head under D181. |
| Dues reminders and water outages | Retain reminders under D266 and area-specific outage notices under D273. |
| Family password reset or a vacated tenancy awaiting closure | Retain the explicit no-notification rules in D116 and D135. |
| Emergency directory | Keep direct calling only under D262. No SOS notification is generated. |

**Proposed implementation defaults.** Save each authorized notification in the app even when the device has no push permission. Open the related screen after checking current access. Show minimal text on a device lock screen. Do not require a general campaign scheduler, audience builder or acknowledgment tracker for this release.

### Module 39 · Community and Resident Services

The eight services selected under D282 are the following.

| No. | Service | Scope and connections |
|---:|---|---|
| 1 | Property sale and rental listings | Offer properties for sale or rent. A listing alone does not change ownership, start a tenancy or create a private rent ledger. |
| 2 | Resident suggestions and feedback | Collect ideas and feedback from residents. Route repair requests through the ticketing workflow. |
| 3 | Lost and found | Publish reports of lost or found items. |
| 4 | Community polls and surveys | Collect community responses. Cooperative elections remain external under D279. |
| 5 | Home services | Request services such as plumbing and electrical work. Apply the appointment cancellation rules in D122 and D140. |
| 6 | Facility reservations and bookings | Book society facilities. Apply cancellation and refund rules under D123, D141 and D247. |
| 7 | Community events and invitations | Publish events and invite residents. An invitation to an event does not itself grant gate access. |
| 8 | Society announcements and newsfeed | Display society notices and news inside the resident portal. Use Module 38 to deliver associated notifications. |

**Scope interpretation.** The final selection omits the local business and service provider directory and a general classifieds marketplace. Defer both. Earlier directory permissions in D62 and D82 do not create an active directory. Preserve the selected property listings, home services and emergency telephone directory.

### Module 40 · Reports, Audit and Data Management

Under D283, provide reports for each enabled module, advanced filters, Excel and PDF export, bulk imports, automated backups and restoration. The existing account audit policies remain unchanged.

| Area | Acceptance check |
|---|---|
| Reports and exports | A permitted export matches the selected society and filtered report. View permission alone cannot authorize an export. |
| Bulk imports | Validate imported data within the target society. Apply the duplicate checks for properties and identities in D235 and D238. |
| Platform audit | Record only society creation and configuration changes under D18. |
| Society work account audit | Keep the events, fields and reviewers defined in D112–D114. Preserve the separate business histories for property transfers, payments and maintenance. |
| Backup and restore | Demonstrate restoration with test records and attachments. Verify that the restored records reference the expected society and that recovery does not send duplicate notifications. |

**Proposed implementation defaults.** Use a preview and row-level validation errors for imports. Test restoration in an isolated environment before using real records. Choose backup frequency, retention, restore permissions and recovery targets during operations setup.

**Scope review complete.** All 40 modules are covered. Section 5 proposes how to deliver them incrementally.

## 2. Recommended operating model

These recommendations remain open for discussion.

### Access and module controls

- Apply a society super admin replacement in one step. Revoke the outgoing person’s administrative sessions and preserve their previous actions under their original identity. Treat any unrelated resident access separately.
- Limit the permissions that a society super admin can assign to the modules the platform super admin has enabled for that society.
- Check the society, module availability and requested action on every request. For resident accounts, also check the relevant property or tenancy. For regular administrators and employees, apply the society-wide record scope in D108.
- Keep the platform controls for identifying the society, signing in, enforcing permissions and recording changes available even when the corresponding management screens are disabled.
- When pending work blocks deactivation, show the number of outstanding items and links to the relevant queues. Check again when the platform super admin retries. Never clear dues or cancel requests to make deactivation possible.
- Once switched off, hide its menus and shortcuts, stop related reminders and block ordinary access through direct links and API calls. Preserve the records and previous decisions so authorized users can resume after reactivation.
- Keep each society’s data separate in reports, searches, background jobs, exports, notifications and uploaded files. Show the platform super admin which society each record belongs to.
- For each society creation or configuration change logged under D18, include the actor, time, society and action. For settings changes, show the previous and new values where appropriate. Exclude secrets and personal documents.

### Managing access to a property

Keep separate records for the person, their login, cooperative membership, ownership, occupancy and responsibility for a bill. Track dates so that a sale, rental change or move does not erase earlier records. Keep each election’s voter list with its governance records under D279.

**Example.** An owner living abroad has a vacant plot and a house rented to two households. The society issues the owner’s login. The owner can switch between properties and create separate accounts for the ground-floor and upper-floor renters. Each renter could report a burst pipe and track the repair from their own login. The office could still take reports by phone.

**Recommended boundaries.** Limit each renter’s access to their rented portion and the shared services they need. Keep the owner’s other properties, ownership documents and the other household’s private information out of view. Apply D61–D69 to the properties selected for the family account. When the owner ends a rental under D87, retain the service history for that property. Keep any unrelated access they have elsewhere.

## 3. Module inventory

All 40 modules are in scope. The list below summarizes the final selections. Proposed defaults and the suggested delivery order are separate from the decision register.

### A. Platform and administration

| ID | Module | Main work |
|---|---|---|
| 01 | Platform and society configuration | Create societies, manage module availability and configure each society’s name, logo, theme colors, platform path, central office and operating rules. |
| 02 | Accounts, roles and permissions | Manage resident and staff logins, recovery, property assignments, combined roles, individual overrides and work account audit access. Apply the handover rules for family removal, tenancy closure, sale, inheritance and employee departure. |
| 03 | Departments and organization | Offer 14 department templates and optional subdepartments. Start with General when none are selected. Otherwise include General Administration once. Manage employees, leadership, leave, approvals, shared queues, routing, distribution and archival. |
| 04 | Administration dashboard | Combine authorized roles and sync personal layouts. Show property and portion occupancy, weighted infrastructure progress, the share of buildable properties completed, membership and staff statistics, application and approval queues, complaint and maintenance indicators, 20 financial indicator groups and critical alerts. Open matching filtered records directly from dashboard statistics. Show both collection rates, separate pending amounts, historical closing balances and ten dues breakdowns. Attribute verified payments to their payment dates and compare equivalent days across months. Default financial activity to the current calendar month with date filters. Simplify the dashboard for one active department. |

### B. Land, property and membership

| ID | Module | Main work |
|---|---|---|
| 05 | Land and master plan | Maintain original land records, provide interactive maps and uploaded official plans, and configure address levels independently for each society. |
| 06 | Property registry | Register properties and separately billed units under buildings. Preserve subdivision and merger history. Support manual entry and validated Excel import with duplicate detection. |
| 07 | Membership and ownership | Issue numbers on formal membership approval. Record individual, joint and organizational ownership, representatives, shares, nominees and ownership history. Detect duplicate owners by identity or registration number. |
| 08 | Booking, files and allotment | Track applications, transferable files, holder and payment history, customizable payment plans and allotment letters. Assign plots manually or from external ballot results only. |
| 09 | Possession | Process owner applications, approvals and society-specific clearance. Schedule demarcation, calculate area adjustments subject to approval, record physical handover and issue possession letters. |
| 10 | Transfers and inheritance | Process sales, gifts, partial transfers and files through approvals and a transfer letter. Record verified heirs and documented shares. Apply D124–D135 and D245–D247 to ownership, access, applications and bookings. |
| 11 | NDC, NOC and certificates | Offer five built-in and custom types. Process online and office applications with configurable requirements and approvals. Issue downloadable PDFs with unique references, QR verification and revocation. |
| 12 | Construction and building control | Review online plans and revisions, track fees and deposits, issue approval letters, schedule inspections and record completion. Manage violation evidence, notices, fines, stop-work orders, appeals and resolutions. |

### C. Residents and security

| ID | Module | Main work |
|---|---|---|
| 13 | Residents and households | Allow optional owner household records with emergency contacts, independent of login accounts. Record only the primary renter for each tenancy under D79. |
| 14 | Rental and occupancy | Owners record property and portion occupancy. Administration can verify or correct it. Track tenancies and assigned society charges, excluding private rent. Retain D70–D90 for access and payments and D127–D135 for inheritance and pending closures. |
| 15 | Vehicles and parking | Review resident submissions and issue stickers, QR passes or RFID tags after approval. Optionally manage designated and visitor parking, allocations, fees and violations. Apply D89, D134 and D137. |
| 16 | Domestic staff and workers | Record sponsorship, CNIC, photograph, administrative verification, optional police verification, cards, permitted times and entry and exit history. Apply D89, D134 and D138. |
| 17 | Visitors and gates | Support advance invitations, QR and OTP passes, resident approval for walk-ins, deliveries, recurring visits and entry and exit logs. Apply D88, D134 and D136. |
| 18 | Security and incidents | Schedule shifts, assign gates, track patrol checkpoints, record incidents and evidence, manage restricted people and vehicles, and follow investigations. |
| 19 | Emergency telephone directory | List emergency telephone numbers and support direct calls only. |

### D. Billing and finance

| ID | Module | Main work |
|---|---|---|
| 20 | Billing and charges | Automatically bill recurring and one-time charges by size, category, occupancy and location, including individual exceptions. Apply renter visibility under D83. |
| 21 | Payments and collections | Manually verify cash, cheques and external bank or wallet transfers. Reconcile deposits and issue receipts. Apply D84, D222 and D224. |
| 22 | Utilities | Bill society-operated utilities at fixed charges only, using the rules in D263 and D265. |
| 23 | Outstanding dues and recovery | Automate reminders, configure late charges, issue notices, manage installment agreements and recovery cases, and require approval for penalty waivers. Apply D90 to departing renters. |
| 24 | Accounting and finance | Maintain double-entry accounts, ledgers, vouchers, income, expenses, bank reconciliation, financial statements and financial year closing. |
| 25 | Budgeting | Manage annual and departmental budgets, project allocations, expenditure approvals, revisions and actual-versus-budget comparisons. |

### E. Operations and municipal services

| ID | Module | Main work |
|---|---|---|
| 26 | Complaints and requests | Track tickets, photos, location, categories, priority, automatic routing, deadlines, escalation, updates, reopening and satisfaction ratings. Apply D42, D121 and D139. |
| 27 | Work orders and field teams | Provide a mobile-friendly dashboard for schedules, team assignments, materials, costs, before and after photos, and supervisor verification. |
| 28 | Infrastructure and assets | Map and identify assets by QR code. Track purchase details, warranties, maintenance schedules, repair history, costs and disposal. |
| 29 | Sanitation and waste | Schedule collection routes, vehicles and crews. Track street cleaning, sewerage maintenance, missed pickups and complaints. |
| 30 | Water supply | Manage area schedules, tube wells, pumps, tanker requests and dispatch, leakage complaints, maintenance and outage notifications. |
| 31 | Parks and shared spaces | Register locations and operating hours. Schedule gardening, staff, maintenance and inspections. Track resident reports. |

### F. Internal operations

| ID | Module | Main work |
|---|---|---|
| 32 | Human resources and payroll | Optionally extend the permanent employee registry with recruitment, full profiles, attendance, shifts, leave, disciplinary records and payroll through final settlement. Preserve D97–D99 and D169. |
| 33 | Procurement, vendors and inventory | Manage vendors, purchase orders and inventory tracking only. |
| 34 | Projects and development | Manage contractors, BOQs, budgets, milestones, progress photos, inspections, measurement books, contractor bills, retention and completion certificates. |
| 35 | Fleet and transport | Track society vehicle and machinery records, assignments, fuel and maintenance only. |

### G. Governance and compliance

| ID | Module | Main work |
|---|---|---|
| 36 | Governance and elections | Maintain committees, office bearers, terms, meetings, AGMs, agendas, minutes, resolutions, voter lists, nominations and externally conducted election results. |
| 37 | Legal cases and document archive | Track legal cases and maintain a digital document archive only. |

### H. Communication, community and reporting

| ID | Module | Main work |
|---|---|---|
| 38 | Communication and notifications | In-app and browser push notifications for the web release. Add mobile push with the future app. Preserve workflow-specific notices and exceptions. |
| 39 | Community and resident services | Property listings, feedback, lost and found, polls and surveys, home services, bookings, events and invitations, society announcements and newsfeed. Apply D122–D123, D140–D141 and D247. |
| 40 | Reports, audit and data management | Module reports, advanced filters, Excel and PDF export, bulk imports, existing audit rules, automated backups and restoration. |

Societies publish public material on their own external websites. Within the platform, Module 38 delivers notices to the intended audience. Access to bills, documents and service cases follows the signed-in user’s permissions.

## 4. FOECHS evidence and questions for the office

The following published examples inform the design. The office should validate working procedures, current fee schedules and document requirements before operational use.

| Public reference | Design implication |
|---|---|
| [FOECHS Extension](https://foechs.com/about/foechs-extension/) | Extension buyers receive distinct communications. Defer Extension records and services until a later rollout under D19. |
| [Possession](https://foechs.com/member-services/possession/) and [earlier possession procedure](https://www.foechs.com/possession-process) | Dues, physical measurement and final adjustments connect the office with field staff. The pages show different fees. Confirm the applicable schedule and keep previous versions. |
| [Construction](https://foechs.com/member-services/construction/) | Track approvals, inspection stages, expiry dates and extensions for drawings. |
| [Transfers](https://foechs.com/member-services/transfer/) | Connect transfer requests to clearances and the relevant documents. Keep the account-access change separate from submitting a request. |
| [Forms and downloads](https://foechs.com/member-services/downloads/) | Distinguish downloadable forms and committee publications from private case files. |

## 5. Proposed implementation plan

This is a recommended build sequence for the FOECHS pilot. It does not change the confirmed scope. Use the main scheme only. Use a separate fictional society in tests to check isolation from the start. Defer FOECHS Extension, commercial licensing and the native mobile app.

### 5.1 First working demonstration

Build the smallest usable path across the first three stages before expanding each module. Use fictional people, addresses and documents. An initial deployment can run with a single department and no HR, accounting or asset configuration.

| Step | What the team can demonstrate | Decision references |
|---|---|---|
| 1. Set up the society | The Platform Super Admin adds the pilot, enables modules and creates the Society Super Admin. Selecting no department templates creates General. | D10–D17, D28–D30, D191–D194 |
| 2. Prepare staff | The Society Super Admin creates a technician and a supervisor with separate work accounts and limited actions. | D94–D111, D173–D184 |
| 3. Register the resident | The office adds two properties, links them to one approved member and issues the owner credentials. The owner signs in once and switches properties. | D34–D49, D232–D238 |
| 4. Report a fault | The owner chooses the correct property, reports a broken streetlight and adds a location and photo. The portal returns a ticket reference. | D269 |
| 5. Dispatch the repair | The configured rule routes the ticket to the department. An authorized user assigns a technician and creates a linked work order. | D173–D184, D270 |
| 6. Verify completion | The technician records materials, costs and photos on a phone. The supervisor verifies the work. The dashboard count links to the matching records. | D228–D229, D270 |
| 7. Close the loop | The resident receives an in-app update and browser push if enabled, opens the ticket and can rate the outcome or reopen the issue. | D269, D281 |

**Demonstration boundary.** The repair can use a location before an asset register is available. Add the streetlight’s asset link later without replacing the ticket. A complaint can therefore be used to test the shared platform early.

### 5.2 Delivery order

Each module appears once under its main delivery stage. Shared functions develop incrementally. For example, the dashboard starts with live ticket counts, then gains financial figures when verified payments are available.

| Stage | Focus | Module IDs | Deliverable |
|---:|---|---|---|
| 1 | Foundation | 01, 02, 03, 04, 40 | Set up societies, role-based accounts, routing and a working dashboard. Prove permission checks and data isolation. Start report, import and recovery tools here and extend them with each module. |
| 2 | Property and people | 05, 06, 07, 13, 14 | Configure addresses, load properties, link memberships and owners, create households and tenancies and switch between authorized properties. Start the pilot with a small sample. |
| 3 | Resident services | 19, 26, 27, 38, 39 | Deliver the ticket-to-repair demonstration, notices and calling directory first. Add the remaining community workflows. Connect paid reservations to billing when available. |
| 4 | Gates and security | 15, 16, 17, 18 | Approve vehicles and workers, manage parking, issue and revoke visitor passes, and handle gate logs and security incidents. |
| 5 | Billing and finance | 20, 21, 22, 23, 24, 25 | Establish the ledger and opening balances. Generate bills, verify payments, reconcile accounts, manage overdue balances and budgets, and verify period-end reports. |
| 6 | Property transactions | 08, 09, 10, 11, 12 | Start with the shared certificate workflow. Link files, allotment, clearance, possession, transfers, inheritance and construction to the property register and ledger. |
| 7 | Assets and municipal operations | 28, 29, 30, 31, 35 | Connect assets and vehicles to field operations, sanitation runs, water supply and shared facility maintenance. |
| 8 | Staff, projects and governance | 32, 33, 34, 36, 37 | Extend the employee registry, manage purchase orders and inventory, deliver project controls and complete governance and legal records. |

### 5.3 First engineering backlog

**Architecture proposal.** Start with a responsive English web interface and one modular backend exposing a versioned API. Keep business rules behind that API so the future phone app uses the same checks. A relational database, private file storage and background jobs support the shared workflows. Frameworks, hosting and repository are implementation choices for this project.

| Order | Engineering task | Completion evidence |
|---:|---|---|
| 1 | Create the project structure, automated checks, schema migrations and test fixtures for two societies. | A fresh setup creates both test societies with the same sample membership number in each without mixing their records. |
| 2 | Resolve the society path, authenticated account, enabled modules, effective role permissions and property assignments for every operation. | A regular staff user cannot read a second society by changing the path, record identifier or export filter. Explicit platform access under D15 remains separate. |
| 3 | Add the employee registry, account types, role overrides, onboarding and module switches. | A permission change forces a fresh login. Pending work blocks module deactivation. Switching off an optional module leaves the employee registry intact. |
| 4 | Add the address hierarchy, properties, units, memberships, ownership, household access and tenancy links. | A family account sees only assigned properties. A renter cannot access another portion’s charges. Owners can manage both properties through one login. |
| 5 | Add ticket creation, attachment storage, routing, work orders and supervisor decisions. | The owner, technician and supervisor complete the demonstration. Repeated submissions do not duplicate jobs or costs. |
| 6 | Add notifications, filtered dashboard counts, exports, sample imports and a recovery test. | The notification opens the authorized ticket. With browser push denied, the in-app record is available. An isolated restore recovers the ticket and photo. |

**Data boundaries.** Keep a stable internal record identifier when membership numbers, login suffixes, ownership or addresses change. Model a person or organization, membership, login, property, unit, ownership share, tenancy and access grant separately. Keep one ticket linked to any necessary work orders. Retain the society and relevant property or tenancy on each record and attachment.

**Suggested initial API surface.** Route requests under a society path such as `/api/v1/societies/{society}`. Resolve access on the server even when the interface hides an action.

| Area | Example operations |
|---|---|
| Session and access | Sign in, sign out, fetch the current account’s permissions and available modules |
| Registry | List authorized properties, select a property, link a member, assign a unit or tenancy |
| Service request | Create a ticket with attachments, read its history, assign work and record status changes |
| Field work | List assigned work, submit evidence, verify completion, return work for correction |
| Resident follow-up | List notifications, open a related record, submit a rating or reopen the ticket |

### 5.4 Open implementation details

The following items can be settled alongside the relevant build. None changes the 40-module inventory.

| Area | Proposed starting point or input needed |
|---|---|
| Society setup | Use sample data for development. Obtain the actual FOECHS address levels, maps, property and member files, staff roles, document requirements and approved fee schedules before importing live data. |
| Changed family or renter login IDs | Show the current ID in an authenticated account view. Offer identity-verified recovery through the office when signed out. Do not rely on a phone number or email being present. |
| Services in progress | On loss of access, apply the existing closure rules to the resident case. Route unfinished work and visits already underway for supervisor review. Configure cancellation charges and refund rules before accepting paid bookings. |
| Finance | Reconcile opening balances, assign payers and effective fee schedules, and settle treatment of late verification in a closed financial year before accounting goes live. |
| Privacy and operations | Confirm who can restore a backup, how long to retain it, and how often to run and test recovery. Exercise the agreed cross-society permissions and audit limits using synthetic data. |
| Existing directory permission | Keep local business and general marketplace screens out of the initial delivery unless added later. Keep the emergency telephone list and property listings. |

## 6. Revision history

- **1.0** — Completed Modules 38–40 (D281–D283). Confirmed in-app and browser push notifications, future mobile push, eight community services and comprehensive reporting and recovery. Reconciled earlier directory references and added the proposed pilot, delivery sequence and first engineering backlog.
- **0.94** — Completed Modules 35–37 (D278–D280). Limited fleet functions to records, assignments, fuel and maintenance. Confirmed cooperative governance and externally conducted elections. Limited legal affairs to case tracking and a digital archive.
- **0.93** — Completed Modules 32–34 (D275–D277). Confirmed full optional HR and payroll, procurement limited to vendors, purchase orders and inventory, and development projects including contractor billing and retention.
- **0.92** — Completed Modules 29–31 (D272–D274). Confirmed sanitation routes and service tracking, area-based water operations and the facility register with maintenance, inspections and resident reports.
- **0.91** — Completed Modules 26–28 (D269–D271). Confirmed full ticketing, mobile field work with supervisor verification and an asset register covering purchase through disposal.
- **0.90** — Completed Modules 23–25 (D266–D268). Confirmed automated recovery reminders, approved penalty waivers, double-entry accounting with financial year closing, and annual, departmental and project budget controls.
- **0.89** — Completed Modules 20–22 (D263–D265). Confirmed automated recurring and one-time billing, manual verification of cash, cheque and external bank or wallet transfers at launch, and fixed utility charges only.
- **0.88** — Completed Modules 17–19 (D260–D262). Confirmed visitor and security workflows. Limited emergency services to a telephone directory and direct calling, including for family and renter accounts.
- **0.87** — Completed Modules 15 and 16 (D257–D259). Confirmed vehicle approval and gate credentials, optional parking management and resident-sponsored domestic worker verification, access schedules and entry records.
- **0.86** — Completed Modules 13 and 14 (D254–D256). Confirmed optional household records with emergency contacts, owner updates and administrative verification of occupancy, and exclusion of private rent payments.
- **0.85** — Completed Module 12 (D251–D253). Confirmed online building plan review and permission, configurable inspection stages, completion certificates and enforcement through appeals and resolution.
- **0.84** — Completed Module 11 (D248–D250). Confirmed five built-in and customizable certificate types, online and office workflows, downloadable PDFs, unique references, online QR verification and revocation.
- **0.83** — Completed Module 10 (D245–D247). Confirmed transfer workflows, verified heirs and shares from succession documents, and sale completion rules for pending applications and the seller’s future personal bookings.
- **0.82** — Completed Module 09 (D242–D244). Confirmed the owner application and possession workflow, society-specific financial clearance and approval of calculated charges or refunds for measured area differences.
- **0.81** — Completed Module 08 (D239–D241). Confirmed transferable files before plot assignment, complete ownership and payment history, manual allotment or external ballot results only, and customizable payment plans.
- **0.80** — Completed Module 07 (D236–D238). Confirmed ownership types, formal membership approval independent of property holdings and identifier-based duplicate detection.
- **0.79** — Completed Module 06 (D233–D235). Confirmed individually owned or rented units with separate bills, full subdivision and amalgamation history, manual entry and validated Excel import with duplicate detection.
- **0.78** — Completed Module 05 (D230–D232). Confirmed full original land records, interactive maps and official plan uploads. Society-specific geographical hierarchies replace D20 and also govern dashboard location filters.
- **0.77** — Completed Module 04 with Round 12 (D227–D229). Added ten queues and ten operational indicators. Selecting a statistic opens the relevant filtered records with authorized actions. Continue with implementation-critical questions for Module 05.
- **0.76** — Confirmed Module 04, Round 11 (D224–D226). Verified payments update the period of actual payment. Monthly comparisons use equivalent elapsed days. The dashboard supports all ten selected breakdowns of outstanding dues.
- **0.75** — Confirmed Module 04, Round 10 (D221–D223). Show both recovery rates using verified payments, display pending amounts separately and use period-end balances for past reporting periods.
- **0.74** — Confirmed Module 04, Round 9 (D218–D220). The Society Super Admin dashboard includes ten billing and recovery indicators and ten accounting and financial indicators. Financial activity defaults to the current calendar month with selectable date filters.
- **0.73** — Confirmed Module 04, Round 8 (D215–D217). Category weights must total 100% and may include zero. Missing progress is excluded with a warning. Construction statistics exclude roads, parks and designated public spaces.
- **0.72** — Confirmed Module 04, Round 7 (D212–D214). Only the Society Super Admin can change infrastructure weights. Progress can be entered manually or calculated automatically for each category. Either administrator confirmation or certificate issuance qualifies a property as completed, with each property counted once.
- **0.71** — Confirmed Module 04, Round 6 (D209–D211). Infrastructure progress uses configurable weights for nine categories. Construction progress measures completed properties as a share of all registered buildable properties.
- **0.70** — Confirmed Module 04, Round 5 (D206–D208). Residential occupancy includes vacant residential plots in its denominator. Partially occupied houses count once as occupied and carry a separate indicator. Infrastructure development and property construction progress are reported separately.
- **0.69** — Confirmed Module 04, Round 4 (D203–D205). The society super admin dashboard includes ten property indicators and nine membership, account, rental and employee indicators. Property and portion occupancy are reported separately.
- **0.68** — Confirmed Module 04, Round 3 (D200–D202). Dashboard preferences sync across devices and adapt to the screen. Newly authorized widgets appear at the bottom. Critical alerts use a separate banner even when the alerts widget is hidden.
- **0.67** — Confirmed Module 04, Round 2 (D197–D199). Generate one dashboard from a user’s authorized work roles and responsibilities. Users can rearrange, hide and restore authorized widgets independently.
- **0.66** — Closed the Module 03 onboarding question in D194. Every nonempty selection includes General Administration exactly once. No selection still creates only General. Confirmed Module 04, Round 1 (D195–D196) on the balanced society overview and automatic single-department layout.
- **0.65** — Completed Module 03 after 18 rounds. D191–D193 cover selection from 14 departments, automatic creation of a General department that can be renamed when the selection is empty, initial routing to General Administration when selected and optional subdepartment templates. The proposed fallback for a partial selection without General Administration is marked separately.
- **0.64** — Confirmed Module 03, Round 17 (D188–D190). Archiving removes only the affected additional assignments. Administration may move or archive each subdepartment individually. New requests for the retiring department go to the default department, which must first be replaced if it is being archived.
- **0.63** — Confirmed Module 03, Round 16 (D185–D187). Archive departments with all history preserved. Require a replacement primary department for every affected employee and resolution of all pending work before archival.
- **0.62** — Confirmed Module 03, Round 15 (D182–D184). Lowest workload counts tasks with administrator-selected statuses across all assigned departments. Random selection applies only to eligible employees tied for the lowest total.
- **0.61** — Confirmed Module 03, Round 14 (D179–D181). Automatic assignment checks department, subdepartment, work category or specialization, work account status and available leave and shift data. If no one qualifies, keep the item unassigned in its department and notify the HOD.
- **0.60** — Confirmed Module 03, Round 13 (D176–D178). The society super admin and respective HODs manage routing categories and rules. Unmatched requests go to the society’s configured default department. Departments using automatic distribution choose between round-robin and lowest active workload.
- **0.59** — Confirmed Module 03, Round 12 (D173–D175). Configurable categories and rules route incoming work automatically. Each department has one shared queue with subdepartment filters and its own method for assigning new work. Clarified D118 for returned assignments.
- **0.58** — Confirmed Module 03, Round 11. Revised D169 so the permanent HOD confirms return in the work portal. No backup confirmer was selected. Added D172 so the first valid decision by either authorized HOD closes the shared approval step.
- **0.57** — Confirmed Module 03, Round 10 (D169–D171). The original attendance-based return rule was superseded in version 0.58. The permanent HOD keeps full access. The society super admin and both HODs receive automatic extension notices.
- **0.56** — Confirmed Module 03, Round 9 (D166–D168). Changes to the permanent HOD’s permissions synchronize automatically. The acting HOD inherits the permanent HOD’s financial approval limit. Coverage extends automatically until the permanent HOD returns, even after the scheduled end date.
- **0.55** — Confirmed Module 03, Round 8 (D163–D165). An acting HOD inherits all HOD permissions during the appointment. The society super admin covers the supervisor during overlapping absences. Each returning officer automatically receives their unfinished approvals.
- **0.54** — Confirmed Module 03, Round 7 (D160–D162). The society super admin appoints an acting HOD for a specified period. The parent HOD automatically covers an absent supervisor. Both pending and incoming approvals route to the temporary replacement.
- **0.53** — Confirmed Module 03, Round 6 (D157–D159). A missing permission escalates the step to the society super admin. A vacant supervisor post routes the step to an authorized parent HOD. Submitters can approve their own requests within their authority.
- **0.52** — Confirmed Module 03, Round 5 (D154–D156). HODs report directly to the society super admin, who alone may appoint them to supervise their own subdepartments. A person holding both posts can approve both steps once when authorized for both.
- **0.51** — Confirmed Module 03, Round 4 (D151–D153). Registered employees with active work accounts can hold either leadership position. One employee can head any number of departments and supervise a subdepartment within a department they head.
- **0.50** — Confirmed Module 03, Round 3 (D148–D150). Only the society super admin appoints, replaces or removes HODs. The society super admin or the relevant HOD can appoint or replace subdepartment supervisors. The society super admin automatically covers vacant HOD posts.
- **0.49** — Confirmed Module 03, Round 2 (D145–D147). Department heads and subdepartment supervisors are optional. Supervisors report to their parent department head. The primary department head is the main reporting officer, and additional heads supervise work in their respective departments.
- **0.48** — Confirmed Module 03, Round 1 (D142–D144). Each society starts with customizable departments and can add one level of subdepartments. Each employee has one primary department and may also work in other departments.
- **0.47** — Finalized Module 02 after 36 rounds. D139–D141 cover automatic closure of the removed family member’s open cases and cancellation of upcoming appointments and facility bookings at the affected property. Added an account overview and handover comparison. Module 03 is next.
- **0.46** — Confirmed Module 02, Round 35 (D136–D138). Removing a family member’s access cancels their outstanding invitations and gate passes for that property. The owner decides separately whether to retain or revoke entry for each vehicle and domestic worker the member registered there.
- **0.45** — Confirmed Module 02, Round 34 (D133–D135). For a renter who leaves during inheritance, confirmation of departure suspends entry permissions while the login stays active until the incoming owner ends the tenancy. The incoming owner sees “Pending closure” without a notification.
- **0.44** — Confirmed Module 02, Round 33 (D130–D132). A departing renter’s tenancy stays open pending inheritance. On transfer, family access to the inherited property requires individual confirmation. Active tenancies transfer automatically with updated renter login IDs, unchanged passwords and preserved history.
- **0.43** — Confirmed Module 02, Round 32 (D127–D129). Recording an owner’s death deactivates their login and preserves ownership and history. While inheritance is pending, existing family members retain their permissions and active renters keep their login IDs and access.
- **0.42** — Confirmed Module 02, Round 31 (D124–D126). Completing a sale deactivates the seller’s owner account after their last property and ends family access to the sold property. A continuing renter’s tenancy transfers automatically with a new login ID and the same password and history.
- **0.41** — Confirmed Module 02, Round 30 (D121–D123). When an owner ends a tenancy, the system closes the departing renter’s open complaints and maintenance requests and cancels upcoming personal services and facility bookings. Paid bookings follow the applicable refund policy.
- **0.40** — Confirmed Module 02, Round 29 (D118–D120). At staff departure, unfinished work returns to each responsible department’s unassigned queue. Applications awaiting the departing administrator’s approval escalate to the society super admin. Reassignment requires the society super admin or an administrator with explicit permission.
- **0.39** — Confirmed Module 02, Round 28 (D115–D117). For a family account linked to multiple owners, the requesting owner or administrator receives the generated password and shares it with the family member. A reset sends no automatic notification and ends every session for that family account.
- **0.38** — Confirmed Module 02, Round 27 (D112–D114). The society work account log covers creation, suspension and permission changes. Role and permission changes retain only the responsible administrator, affected account, date and time. The society super admin and administrators with explicit audit permission can review the log.
- **0.37** — Confirmed Module 02, Round 26 (D109–D111). Work accounts combine permissions across multiple roles. Individual overrides can add or remove actions. A permission change signs affected staff out of their work sessions and requires a fresh login.
- **0.36** — Confirmed Module 02, Round 25 (D106–D108). The society super admin manages customizable roles and individual overrides. Each permitted action applies to all records in the authorized module within that society. Added checks for independent actions, society boundaries and separate resident access.
- **0.35** — Confirmed Module 02, Round 24 (D103–D105). First-login password changes are optional for all work accounts. Authorized administrators reset employee passwords, the society super admin resets regular administrator passwords, and only the platform super admin can replace a forgotten society super admin password.
- **0.34** — Confirmed Module 02, Round 23 (D100–D102). Regular administrators and employees use their employee ID and a system-generated initial password shared by an authorized administrator. The platform super admin assigns the society super admin’s username and password.
- **0.33** — Confirmed Module 02, Round 22 (D97–D99) and clarified D94. The basic employee registry stays available independently of advanced HR and payroll. The society super admin needs no employee link. Work access ends automatically on the effective employment end date and all historical records are preserved.
- **0.32** — Confirmed Module 02, Round 21 (D94–D96). Society work accounts require linked employee records. Society super admins and authorized administrators can create non-administrative staff accounts. Employees who are residents use separate credentials for work and resident access.
- **0.31** — Confirmed Module 02, Round 20 (D91–D93). Administration issues credentials from existing membership records. Any linked owner or society administration can reset the family login password. Each owner removes only their own property access.
- **0.30** — Confirmed Module 02, Round 19 (D88–D90). Owner-initiated move-out cancels outstanding invitations and passes, revokes linked vehicle and domestic staff access and transfers unpaid renter balances to the owner. Historical records remain available.
- **0.29** — Confirmed Module 02, Round 18 (D85–D87). Renter services start immediately. The recorded end date does not disable access. Only the current owner can end the tenancy in the platform. Society administration retains its separate suspension power.
- **0.28** — Confirmed Module 02, Round 17 (D82–D84). Renters can independently use all ten everyday services, see charges assigned to their tenancy or portion and pay only bills assigned to them.
- **0.27** — Confirmed Module 02, Round 16 (D79–D81). Record one primary renter and issue one login per tenancy. The property owner can view all renter activity associated with the rental.
- **0.26** — Confirmed Module 02, Round 15 (D76–D78). Renters can change passwords voluntarily. The current property owner or society administration can regenerate a forgotten password. An active renter’s login ID changes automatically on primary owner handover, preserving the password, history and access.
- **0.25** — Confirmed Module 02, Round 14 (D73–D75). Full name is the only required personal detail for renter accounts. Each renter receives an owner-based login ID with a unique renter suffix and a system-generated password shared by the owner.
- **0.24** — Confirmed Module 02, Round 13 (D70–D72). Renters can be assigned a whole property or separate portions. The start date is mandatory. The end date and agreement upload are optional. Accounts activate immediately and society administration can review and suspend them.
- **0.23** — Confirmed Module 02, Round 12 (D67–D69). Owners can change assigned properties at any time. Account removal or loss of the last assignment deactivates the account while keeping its history. One login covers properties under different owners after confirmation.
- **0.22** — Confirmed Module 02, Round 11 (D64–D66). Owners select one or more properties when creating a family account. Family members can independently pay outstanding charges and view household records. They can manage only records they created.
- **0.21** — Confirmed Module 02, Round 10 (D61–D63). Family accounts share fixed permissions, all ten everyday services and full property financial visibility. Property scope, payment authority and access to other household users’ records are next.
- **0.20** — Confirmed Module 02, Round 9 (D58–D60). Family members may change passwords at any time. The owner or society administration can regenerate a forgotten password. Confirmation by a new primary owner automatically replaces the login ID and preserves account history.
- **0.19** — Confirmed Module 02, Round 8 (D55–D57). A full name is sufficient to create a family account. The system assigns a login ID using the owner’s membership number and a unique suffix. The owner shares the generated initial password.
- **0.18** — Confirmed Module 02, Round 7 (D52–D54). The owner can add anyone and decides whether to grant a login regardless of age. Family accounts activate immediately and society administration can see, review and suspend them.
- **0.17** — Confirmed Module 02, Round 6 (D49–D51). Each society sets numbering rules with a manual override. Owners add and verify their first email in profile settings. The office verifies identity and issues a new password for owners who have no registered email.
- **0.16** — Confirmed Module 02, Round 5 (D46–D48). One membership number covers all of an owner’s properties in the same society. Email is optional and required for email recovery. Owners verify changes through the existing email or seek office assistance if access is lost.
- **0.15** — Confirmed Module 02, Round 4 (D43–D45). Owners sign in with a membership number and password. The office provides the initial password, changing it is optional, and owners can request a reset link at their registered email address.
- **0.14** — Confirmed Module 02, Round 3 (D40–D42). When the designated primary owner changes without a sale, suspend family access pending confirmation, preserve renter access for valid agreements and carry open property complaints and maintenance requests forward with their history.
- **0.13** — Confirmed Module 02, Round 2 (D37–D39) and revised D35–D36. Society administration selects and changes the primary owner. Other co-owners remain on record without an account or viewing rights based on co-ownership. This replaces the view-only rule in version 0.12.
- **0.12** — Confirmed Module 02, Round 1 (D34–D36). The society creates logins manually after owner registration. One account covers all properties in a society. The original provision for view-only co-owner access was superseded in version 0.13.
- **0.11** — Finalized Module 01 after eight rounds. Confirmed all six categories of configurable operating rules, a per-change decision for pending applications and preparation for future commercial licensing (D31–D33). Added acceptance checks and opened the Module 02 decision queue.
- **0.10** — Confirmed Module 01, Round 7 (D28–D30). The platform super admin issues the initial society super admin credentials and has sole authority to replace the appointee. Replacement automatically ends the outgoing person’s administrative access and preserves historical records.
- **0.9** — Confirmed Module 01, Round 6 (D25–D27). The resident portal, future mobile app, administration dashboard and simplified staff interfaces will use English only.
- **0.8** — Confirmed Module 01, Round 5 (D22–D24). Each society customizes its name, logo and theme colors, maintains its own public website and uses a dedicated path on the shared platform domain.
- **0.7** — Confirmed Module 01, Round 4 (D19–D21). The pilot covers the main FOECHS scheme. Each society uses one central office and the same five address levels. FOECHS Extension remains in future scope.
- **0.6** — Confirmed Module 01, Round 3 (D16–D18). The society super admin controls selected features independently. Pending work blocks module deactivation. The platform super admin’s audit log covers only society creation and configuration changes.
- **0.5** — Confirmed Module 01, Round 2 (D13–D15). Only the platform super admin controls module availability. Selected important features can be configured. The platform super admin has unrestricted access to private records across societies.
- **0.4** — Confirmed Module 01, Round 1 (D10–D12). One platform super admin creates societies. Each society has one super admin who manages its administrators and their permissions.
- **0.3** — Revised D07. The society provides owner credentials. Owners may create and manage separate accounts for family members and renters. Their specific service permissions remain open for Module 02.
- **0.2** — Recorded the initial FOECHS pilot scope and 40 proposed modules.
