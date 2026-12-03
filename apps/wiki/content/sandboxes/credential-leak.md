A phishing page takes the Company's credentials, and a stranger uses them. Whatever the Design looks like, the stolen key still works until it is changed. See [Credential leak](/incidents/credential-leak).

Look at the incident banner: the problem is access, not load, and Apdex may look fine while the stranger is still in. This is why real teams rotate keys as soon as they suspect a phish.

## In the real world

Twitter's [update on its July 2020 incident](https://blog.twitter.com/en_us/topics/company/2020/an-update-on-our-security-incident) says attackers used a phone spear phishing attack on a small number of employees to get credentials for internal support tools. The FTC's [revised complaint against Uber](https://www.ftc.gov/system/files/documents/cases/1523054_uber_technologies_revised_complaint_0.pdf) alleges intruders used an access key an engineer had posted on a code-sharing site.

:::Spoiler
**These pass.**

- Use Rotate credentials from the incident banner. The old key stops working, so the stranger is out. A slow reaction still works.

**These fail.**

- Doing nothing.
- Bigger App Servers, or a WAF placed in front. They do not revoke the stolen credentials.
:::
