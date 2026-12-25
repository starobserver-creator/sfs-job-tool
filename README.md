# SFS Job Tool

Save job details from USAJOBS. Use the saved details to fill the SFS Application History form.

**The script does not submit the form.**

## Prerequisites

Before you start, make sure that you have:

- A desktop browser that supports Violentmonkey.
- The Violentmonkey browser extension, installed and enabled.
- Access to a USAJOBS job announcement.
- An SFS account with access to the Application History form.

Use the same browser profile for both websites.
Allow Violentmonkey to run on USAJOBS and SFS.

You do not need Node.js, an API key, or an external library to use the script.
Sign in to SFS yourself. Do not put your password in the script.

## Install the script

1. Open **usajobs-extractor.user.js** in this repository.
2. Select **Raw** to show the complete file.
3. Copy the file contents.
4. Open the Violentmonkey dashboard.
5. Select **Create a new script**.
6. Replace the template with the file contents.
7. Save the script.
8. Reload the USAJOBS and SFS pages.

To update the script, replace the contents of the existing script. Do not install a second copy.

## Save from the applications dashboard

1. Open `https://www.usajobs.gov/applicant/dashboard/applications/`.
2. Find the application you want to record.
3. Select **Save job for SFS** on that result.
4. Wait for the saved message. Check the job title and applied date.
5. Open SFS and select **Fill saved job details**.

The script reads the linked announcement in the background. You do not need to open it first.
When the dashboard loads, the script prepares every visible result in the background. It makes one read-only request for each result and, in Chrome, one on-device summary. It saves nothing until you select a result.
It also prepares a result when you point at or focus its button.
It supports new results loaded by dashboard filters.
A click uses the prepared result once. A later click prepares the job again.
Each save replaces the previous job. Record one job at a time.
The saved message on the previous result clears when you save another job.

The applied date comes only from **You applied on** in that result.
The script does not use closing dates or today's date.
If the applied date is missing, filling clears Date Applied and shows a warning.
If the announcement cannot be read or its control number does not match, the previous saved job stays unchanged.

## Save directly from an announcement

1. Open a USAJOBS job announcement.
2. Select **Save job details**.
3. Make sure that the message shows the correct job title and announcement number.

The script saves one job in Violentmonkey storage.
A new save replaces the previous job.
The saved job stays available after a page reload or browser restart.

## Chrome built-in AI summary

When you save a job, the script sends the extracted duties text to the Chrome built-in AI model (Gemini Nano) and asks for one complete paragraph summary.
The script uses built-in AI only in Chrome. In other browsers, it uses the cleaned duties text and never calls a model.
The script checks `LanguageModel` first, then `window.ai.languageModel`, in the page.
It uses the model only when its availability is `available`. It writes the summary into the saved job, and SFS uses that text.
The summary starts before you click. On an announcement page, it starts when the page loads. On the applications dashboard, it starts when the page loads for each visible result, and again when you point at or focus a **Save job for SFS** button. A prepared result is used once by the next click on that result, so the save feels fast.
The summary request is on-device. The script does not send the duties to an external server.
The instruction asks for a concise present tense paragraph that sounds like a hiring manager wrote it. It asks for two to four sentences, about 35 to 50 words, and no past tense such as "executed on" or "was responsible for".
It also asks the model to keep the job posting's terminology and keywords, such as RMF, Zero Trust, and continuous monitoring. The model writes "and" where a keyword has an ampersand, for example "POA and M", because the SFS field rejects the ampersand character.
The model must be installed and ready in Chrome. If it is missing, still downloading, or returns an error, the script saves the cleaned duties text instead and shows a message.
The summary then goes through the same cleanup as duties text: one paragraph, no colons, no `<`, `>`, or `&`.
A summary needs a new save. Older saved jobs keep their saved description until you save them again.

## Fill the SFS form

**CAUTION:** This action replaces existing values in matching fields. Empty saved values clear those fields.

1. Sign in to SFS.
2. Open the Application History Edit page.
3. Select **Fill saved job details**.
4. Read the message for warnings and the job identity.
5. Check each field for accuracy.
6. Check Date Applied and Status. Enter missing information yourself.

The script does not select **Submit**. It does not call a form submission method.
Dashboard saves fill Date Applied. Direct announcement saves leave Date Applied unchanged and show a reminder.
If the saved announcement says Accepting applications, the script sets Status to Applied, replacing the current selection.
Closed or unknown announcement statuses leave Status unchanged.
Save the job again before filling to refresh its open status. Older saved jobs without this status need a new save.
The script does not change Status Other or hidden fields.

## Fields

| USAJOBS data | SFS field |
| --- | --- |
| Dashboard applied date | Date Applied |
| Job title | Position Title |
| Announcement number | USAJOBS Control Number / Announcement Number |
| Agency classification | Agency Type |
| Agency name | Agency Name |
| Duty location | Duty Location |
| Contact first name, or agency name when both personal names are empty | Contact First Name |
| Contact last name | Contact Last Name |
| Agency email | Contact Email Address |
| Duties | Description of Activity |

The saved data also includes the department, contact label, and contact website.
The SFS form has no matching fields for these values.

## Limits

- The description contains Duties only. It does not contain Summary text.
- The script removes pay-plan grade artifacts such as `NH03.` or `GS-12.` from duty text.
- The script removes position summaries and qualification lines that are not duties, such as "This position serves as ...", "The incumbent serves as ...", and "Experienced in ...".
- The description is one paragraph of sentences. The script replaces colons with sentence breaks. Digit colons such as 12:30 become 1230, so the description contains no colon.
- The AI summary asks for about 35 to 50 words and no more than 320 characters, so it fits the 500-character SFS limit. The script shows a warning if it shortens the text.
- The SFS Description validator rejects `<`, `>`, and `&` and requires text. The script writes `&` as "and", `<` as "less than", and `>` as "greater than".
- If no description is available, the script leaves Description of Activity unchanged and shows a warning. Do not leave this required field empty.
- The saved description has a maximum of 250 words.
- The SFS description field allows only 500 characters. The script shortens the text and shows a warning.
- Other fields use the character limits on the form. The script reports text that it shortens.
- Missing information stays empty, except for the agency-name fallback described below.
- If both personal-name fields are empty, Contact First Name uses the agency name. Contact Last Name stays empty.
- The script shows a warning for this fallback. Review the field; an agency is not a person.
- The script splits only simple two-part contact names. Check compound names yourself.
- A help desk is not a person. Its label does not fill the personal-name fields.
- Duty locations come from the Location section, not the agency mailing address.
- SFS receives only recognized city/state or state values. Text such as Location Negotiable After Selection is omitted with a warning.
- If no recognized location is available, Duty Location is cleared. Enter the correct location yourself.
- When it extracts an announcement, the script saves only the first recognized duty location, in the listed order. Semicolon-separated location lists are split first. If an older saved job has several locations, SFS receives only the first recognized one.
- Department of the Army maps to Federal Executive. Other exact agency-type labels also match.
- An uncertain agency type resets the list to Please select. Select the correct type yourself.
- A website layout change can stop extraction or filling. Check the result before you use it.

## Storage and permissions

The script uses two Violentmonkey permissions:

- `GM_setValue`: save the job data.
- `GM_getValue`: read the saved job data.

These functions share the saved data between both websites for this script.
The script does not use the clipboard or show JSON.
It does not read passwords, cookies, or security tokens.
A dashboard save makes one read-only request to the linked USAJOBS announcement.
This request omits credentials and rejects redirects. It does not call application tracking or editing links.
The websites and extension can have their own network activity and storage settings.

The script is enabled on these HTTPS sites:

- `usajobs.gov`
- `www.usajobs.gov`
- `sfs.opm.gov`

Controls appear only when the script detects a supported announcement or form.
Local HTML files do not activate the installed script.

## Troubleshooting

| Problem | Action |
| --- | --- |
| The button is missing. | Enable the script and site access in Violentmonkey. Reload the supported page. |
| The message says No saved job. | Open the announcement and select Save job details first. |
| The saved data is invalid. | Save the job again on USAJOBS. |
| Storage is unavailable. | Check the extension permissions. Use the same browser profile on both sites. |
| The wrong job appears. | Save the correct announcement. Then fill the form again. |
| A field is empty or shortened. | Read the warning. Check the announcement and correct the form yourself. |

## Verification

Local browser tests checked extraction, storage handling, field replacement, text limits, and missing data.
The tests also checked that no submission or Submit click occurred.
The tests used saved HTML and simulated Violentmonkey storage functions.
Dashboard tests also checked applied dates, job matching, missing dates, failed requests, and dynamically loaded results.
Announcement responses and storage were simulated.
Tests did not access your live account or actual extension storage.

Saved website pages and extracted sample data are not included in this repository.
They can contain personal information or security tokens.
