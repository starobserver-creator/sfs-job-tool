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

## Save job details

1. Open a USAJOBS job announcement.
2. Select **Save job details**.
3. Make sure that the message shows the correct job title and announcement number.

The script saves one job in Violentmonkey storage.
A new save replaces the previous job.
The saved job stays available after a page reload or browser restart.

## Fill the SFS form

**CAUTION:** This action replaces existing values in matching fields. Empty saved values clear those fields.

1. Sign in to SFS.
2. Open the Application History Edit page.
3. Select **Fill saved job details**.
4. Read the message for warnings and the job identity.
5. Check each field for accuracy.
6. Enter or check Date Applied and Status yourself.

The script does not select **Submit**. It does not call a form submission method.
The script does not change Date Applied, Status, Status Other, or hidden fields.

## Fields

| USAJOBS data | SFS field |
| --- | --- |
| Job title | Position Title |
| Announcement number | USAJOBS Control Number / Announcement Number |
| Agency classification | Agency Type |
| Agency name | Agency Name |
| Duty location | Duty Location |
| Contact first name | Contact First Name |
| Contact last name | Contact Last Name |
| Agency email | Contact Email Address |
| Duties | Description of Activity |

The saved data also includes the department, contact label, and contact website.
The SFS form has no matching fields for these values.

## Limits

- The description contains Duties only. It does not contain Summary text.
- The saved description has a maximum of 250 words.
- The SFS description field allows only 500 characters. The script shortens the text and shows a warning.
- Other fields use the character limits on the form. The script reports text that it shortens.
- Missing information stays empty. The script does not invent contact information.
- The script splits only simple two-part contact names. Check compound names yourself.
- A help desk is not a person. Its label does not fill the personal-name fields.
- Duty locations come from the Location section, not the agency mailing address.
- Multiple duty locations are separated by semicolons. Check the result if the form limit removes locations.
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
It makes no network requests itself.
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
They did not test the live SFS site or actual extension storage.

Saved website pages and extracted sample data are not included in this repository.
They can contain personal information or security tokens.

## Writing standard

This guide uses ASD-STE100 principles: short sentences, direct instructions, and consistent terms.
Product names, interface labels, and code identifiers are technical terms.
This guide has not had a complete ASD-STE100 dictionary or compliance review.
