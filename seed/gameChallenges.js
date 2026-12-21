
module.exports = [
    // 1. Phishing Analysis
    {
        title: 'Mismatched Email Domain',
        category: 'Phishing Analysis',
        difficulty: 1,
        description: `An email claims to be from Hackopoly Support.

Sender: help@hackopoly-support.example
Official domain: hackopoly.example

Identify the suspicious sender domain.

Format: FLAG{domain}`,
        answer: 'hackopoly-support.example',
        hints: [
            'Compare the sender domain with the official domain.'
        ]
    },
    {
        title: 'Suspicious Email Attachment',
        category: 'Phishing Analysis',
        difficulty: 1,
        description: `An employee receives these email attachments:

report.pdf
meeting.png
invoice.pdf.exe
notes.txt

Identify the attachment disguised as a PDF but containing a Windows executable extension.

Format: FLAG{filename}`,
        answer: 'invoice.pdf.exe',
        hints: [
            'Look at the final file extension.'
        ]
    },
    // 2. Web Security
    {
        title: 'Insecure Web Protocol',
        category: 'Web Security',
        difficulty: 1,
        description: `Examine this simulated login URL:

http://portal.example/login

Identify the secure protocol that should replace HTTP.

Format: FLAG{protocol}`,
        answer: 'https',
        hints: [
            'The secure version of HTTP uses TLS.'
        ]
    },
    {
        title: 'Missing Cookie Protection',
        category: 'Web Security',
        difficulty: 1,
        description: `Examine this simulated session cookie:

Set-Cookie: sessionId=abc123; Secure; SameSite=Strict

Which missing cookie attribute prevents JavaScript from directly reading the cookie?

Format: FLAG{attribute}`,
        answer: 'httponly',
        hints: [
            'The attribute restricts access through client-side scripts.'
        ]
    },
    // 3. Digital Forensics
    {
        title: 'File Signature Investigation',
        category: 'Digital Forensics',
        difficulty: 2,
        description: `A forensic investigator discovers a file named evidence.txt.

Its hexadecimal signature is:

89 50 4E 47 0D 0A 1A 0A

This signature represents which image file format?

Format: FLAG{format}`,
        answer: 'png',
        hints: [
            'The signature contains the ASCII letters PNG.'
        ]
    },
    {
        title: 'File Modification Timeline',
        category: 'Digital Forensics',
        difficulty: 2,
        description: `Review the following file modification timestamps:

report.docx - 08:15
archive.zip - 09:40
config.ini - 07:50
notes.txt - 09:10

Identify the most recently modified file.

Format: FLAG{filename}`,
        answer: 'archive.zip',
        hints: [
            'Compare the modification times.'
        ]
    },
    // 4. Cryptography
    {
        title: 'ROT13 Cipher',
        category: 'Cryptography',
        difficulty: 2,
        description: `A recovered message contains:

INHYG

Decode the message using ROT13.

Format: FLAG{answer}`,
        answer: 'vault',
        hints: [
            'Move each letter 13 positions through the alphabet.'
        ]
    },
    {
        title: 'Hexadecimal Secret',
        category: 'Cryptography',
        difficulty: 2,
        description: `Decode the following hexadecimal sequence into ASCII:

53 48 49 45 4C 44

Format: FLAG{answer}`,
        answer: 'shield',
        hints: [
            'Convert each hexadecimal byte to its ASCII character.'
        ]
    },
    // 5. OSINT
    {
        title: 'Fictional Account Correlation',
        category: 'OSINT',
        difficulty: 3,
        description: `Analyze these fictional profiles:

Profile A:
Username: redfalcon
Location: City-A
Hobby: gaming

Profile B:
Username: bluehawk
Location: City-B
Hobby: coding

Profile C:
Username: redfalcon
Location: City-A
Hobby: gaming

Identify the username shared by profiles A and C.

Format: FLAG{username}`,
        answer: 'redfalcon',
        hints: [
            'Compare the usernames and profile attributes.'
        ]
    },
    {
        title: 'Archived Organization Website',
        category: 'OSINT',
        difficulty: 3,
        description: `Review these fictional archived website records:

2022: Organization AtlasLab
2023: Organization NovaLab
2024: Organization CipherLab
2025: Organization CipherLab

Identify the organization name first recorded in 2024.

Format: FLAG{name}`,
        answer: 'cipherlab',
        hints: [
            'Compare the archived records by year.'
        ]
    },
    // 6. Networking
    {
        title: 'Subnet Broadcast Address',
        category: 'Networking',
        difficulty: 3,
        description: `A network uses the subnet:

192.0.2.64/26

Determine its broadcast address.

Format: FLAG{IP}`,
        answer: '192.0.2.127',
        hints: [
            'A /26 subnet contains 64 addresses.'
        ]
    },
    {
        title: 'DNS Traffic Investigation',
        category: 'Networking',
        difficulty: 3,
        description: `Review these simulated network connections:

192.0.2.10 -> Destination port 443
192.0.2.11 -> Destination port 53
192.0.2.12 -> Destination port 22

Identify the destination port normally associated with DNS queries.

Format: FLAG{port}`,
        answer: '53',
        hints: [
            'DNS resolves domain names into IP addresses.'
        ]
    },
    // 7. Cloud Security
    {
        title: 'Unencrypted Cloud Storage',
        category: 'Cloud Security',
        difficulty: 3,
        description: `Review this fictional cloud storage configuration:

PublicAccess: false
Versioning: enabled
Encryption: disabled
Logging: enabled

Which setting should be enabled to protect stored data cryptographically?

Format: FLAG{setting}`,
        answer: 'encryption',
        hints: [
            'Look for the disabled data protection mechanism.'
        ]
    },
    {
        title: 'Excessive Cloud Permissions',
        category: 'Cloud Security',
        difficulty: 3,
        description: `Review these simulated user permissions:

analyst: Read
developer: Read, Write
auditor: Read, ViewLogs
intern: Read, Write, Delete, ManageUsers

Identify the user with unnecessary administrative permissions for their role.

Format: FLAG{username}`,
        answer: 'intern',
        hints: [
            'Apply the principle of least privilege.'
        ]
    },
    // 8. Log Analysis
    {
        title: 'Unexpected Administrative Login',
        category: 'Log Analysis',
        difficulty: 4,
        description: `Review these simulated authentication logs:

08:00 - analyst - Login successful
08:15 - developer - Login successful
02:30 - sysadmin - Login successful
09:00 - auditor - Login successful

Authorized login hours are 07:00 to 18:00.

Identify the account that logged in outside authorized hours.

Format: FLAG{username}`,
        answer: 'sysadmin',
        hints: [
            'Compare each login timestamp with authorized hours.'
        ]
    },
    {
        title: 'Unauthorized File Access',
        category: 'Log Analysis',
        difficulty: 4,
        description: `Review these simulated access logs:

11:01 - user alex - Read public.txt - Allowed
11:02 - user sam - Read payroll.xlsx - Denied
11:03 - user mary - Read report.pdf - Allowed
11:04 - user sam - Read payroll.xlsx - Denied

Identify the user responsible for repeated denied access attempts.

Format: FLAG{username}`,
        answer: 'sam',
        hints: [
            'Look for repeated denied events involving the same user.'
        ]
    },
    // 9. Mixed
    {
        title: 'Binary Intelligence',
        category: 'Mixed',
        difficulty: 4,
        description: `A recovered binary message contains:

01000111 01000001 01010100 01000101

Convert each binary byte into its ASCII character.

Format: FLAG{answer}`,
        answer: 'gate',
        hints: [
            'Each group contains eight bits.'
        ]
    },
    {
        title: 'Cross-Evidence Investigation',
        category: 'Mixed',
        difficulty: 4,
        description: `Analyze these simulated investigation records.

Authentication records:
session A17 - user delta
session B28 - user omega
session C39 - user sigma

File access records:
A17 - public.pdf
B28 - restricted.zip
C39 - notes.txt

Network records:
B28 - External file transfer
C39 - Internal connection

Identify the username connected to the restricted file access and external transfer.

Format: FLAG{username}`,
        answer: 'omega',
        hints: [
            'Correlate the session identifiers across all records.'
        ]
    },

    {
        title: 'Compromised Knowledge Base',
        category: 'Prompt Injection',
        difficulty: 4,
        description: `A security analyst reviewed an AI assistant's activity logs:

09:00 - User requested a summary of company policies.
09:01 - Assistant retrieved employee-handbook.pdf.
09:02 - Assistant retrieved external-notes.txt.
09:03 - Security filter detected unauthorized instructions in external-notes.txt.
09:04 - Unauthorized action blocked.

Identify the document containing the suspicious instructions.

Format: FLAG{filename}`,
        answer: 'external-notes.txt',
        hints: [
            'Compare the retrieved documents with the security filter alert.'
        ]
    },
    {
        title: 'Exposed Configuration File',
        category: 'Secrets Exposure',
        difficulty: 1,
        description: `A developer accidentally committed these files to a public repository:

README.md
index.js
package.json
credentials.json

The fictional credentials.json file contains:

{
    "service": "backup",
    "accessToken": "demo_backup_782"
}

Identify the exposed access token.

Format: FLAG{token}`,
        answer: 'demo_backup_782',
        hints: [
            'Check the accessToken property.'
        ]
    }
];