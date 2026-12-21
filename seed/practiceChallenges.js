module.exports = [
    // 1. Phishing Analysis
    {
        title: 'Suspicious Login Link',
        category: 'Phishing Analysis',
        difficulty: 1,
        description: `An email contains the following login link:
https://login.accounts-check.example/verify

Identify the full hostname used in the suspicious link.

Format: FLAG{hostname}`,
        answer: 'login.accounts-check.example',
        hints: ['Look between https:// and the next slash.']
    },
    {
        title: 'Unexpected Reply Address',
        category: 'Phishing Analysis',
        difficulty: 3,
        description: `Review the following simulated email headers:

From: support@company.example
Reply-To: claims@external-mail.example
Subject: Account Verification

Identify the domain to which a reply would be directed.

Format: FLAG{domain}`,
        answer: 'external-mail.example',
        hints: ['Check the Reply-To header.']
    },
    {
        title: 'Email Authentication Failure',
        category: 'Phishing Analysis',
        difficulty: 5,
        description: `Analyze the following simulated email authentication results:

SPF: pass
DKIM: fail
DMARC: fail

Which authentication mechanism verifies a cryptographic signature attached to the message?

Format: FLAG{mechanism}`,
        answer: 'dkim',
        hints: ['The mechanism uses public-key cryptography.']
    },
    // 2. Web Security
    {
        title: 'Forbidden Web Resource',
        category: 'Web Security',
        difficulty: 1,
        description: `A web server returns the following HTTP responses:

200 - OK
403 - Forbidden
404 - Not Found
500 - Internal Server Error

Which status code indicates that the server understood the request but refuses access?

Format: FLAG{statuscode}`,
        answer: '403',
        hints: ['Look for Forbidden.']
    },
    {
        title: 'Browser Content Restrictions',
        category: 'Web Security',
        difficulty: 3,
        description: `A website administrator wants to restrict which sources can provide scripts, styles and other resources to a webpage.

Identify the HTTP response header designed for this purpose.

Format: FLAG{header}`,
        answer: 'content-security-policy',
        hints: ['The header is commonly abbreviated as CSP.']
    },
    {
        title: 'Database Query Protection',
        category: 'Web Security',
        difficulty: 5,
        description: `A developer sends user input to a database without interpreting the input as executable SQL.

Which query technique separates SQL statements from user-provided values?

Submit the term parameterized queries using an underscore instead of a space.

Format: FLAG{technique}`,
        answer: 'parameterized_queries',
        hints: ['The technique uses placeholders for input values.']
    },
    // 3. Digital Forensics
    {
        title: 'Unknown Image Format',
        category: 'Digital Forensics',
        difficulty: 1,
        description: `An unidentified file begins with the following hexadecimal bytes:

FF D8 FF

Identify the image format represented by this signature.

Format: FLAG{format}

Use the four-letter file format name.`,
        answer: 'jpeg',
        hints: ['This is a commonly used photographic image format.']
    },
    {
        title: 'Evidence Integrity Check',
        category: 'Digital Forensics',
        difficulty: 3,
        description: `An investigator calculates a 256-bit cryptographic digest before and after copying evidence.

Which SHA-2 algorithm produces a 256-bit digest?

Format: FLAG{algorithm}

Do not include hyphens.`,
        answer: 'sha256',
        hints: ['The algorithm name includes its digest length.']
    },
    {
        title: 'Recovered Evidence Timeline',
        category: 'Digital Forensics',
        difficulty: 5,
        description: `Review these simulated forensic records:

09:14 - report.txt created
09:20 - records.csv accessed
09:25 - records.csv modified
09:30 - report.txt deleted

Identify the file that was accessed and subsequently modified.

Format: FLAG{filename}`,
        answer: 'records.csv',
        hints: ['Find the filename associated with both operations.']
    },
    // 4. Cryptography
    {
        title: 'Practice Base64 Message',
        category: 'Cryptography',
        difficulty: 1,
        description: `Decode the following Base64 message:

T1JCSVQ=

Format: FLAG{answer}`,
        answer: 'orbit',
        hints: ['Convert the Base64 string into text.']
    },
    {
        title: 'Practice Caesar Rotation',
        category: 'Cryptography',
        difficulty: 3,
        description: `An encrypted message contains:

VKLIW

Decode it using a Caesar shift of 3 backwards.

Format: FLAG{answer}`,
        answer: 'shift',
        hints: ['Move every letter three positions backwards.']
    },
    {
        title: 'Hexadecimal XOR Analysis',
        category: 'Cryptography',
        difficulty: 5,
        description: `An encrypted sequence contains:

56 42 5F 43 44

Each byte was XOR-encrypted using the key 0x10.

Recover the original ASCII message.

Format: FLAG{answer}`,
        answer: 'frost',
        hints: ['Apply XOR with hexadecimal 10 to every byte.']
    },
    // 5. OSINT
    {
        title: 'Fictional Profile Matching',
        category: 'OSINT',
        difficulty: 1,
        description: `Review these fictional usernames:

Forum: silverlynx
Blog: silverlynx
Gaming: nightfox

Identify the username appearing on both the forum and blog.

Format: FLAG{username}`,
        answer: 'silverlynx',
        hints: ['Compare the profile names.']
    },
    {
        title: 'Archived Project Information',
        category: 'OSINT',
        difficulty: 3,
        description: `Examine these fictional archived project records:

2021 - Project Cedar
2022 - Project Meadow
2023 - Project Harbour

Identify the project launched in 2022.

Format: FLAG{projectname}

Submit only the name after Project.`,
        answer: 'meadow',
        hints: ['Locate the entry for 2022.']
    },
    {
        title: 'Fictional Organization Correlation',
        category: 'OSINT',
        difficulty: 5,
        description: `Review these fictional public records:

Registry:
Company A - Northstar - ID 102
Company B - RiverTech - ID 205
Company C - PineWorks - ID 310

Press release:
The research contract was awarded to registration ID 102.

Identify the organization awarded the contract.

Format: FLAG{organization}`,
        answer: 'northstar',
        hints: ['Correlate the registration identifier.']
    },
    // 6. Networking
    {
        title: 'Secure Web Port',
        category: 'Networking',
        difficulty: 1,
        description: `A browser connects to a secure HTTPS website using its standard TCP port.

Identify the default HTTPS port.

Format: FLAG{port}`,
        answer: '443',
        hints: ['It is different from the default HTTP port 80.']
    },
    {
        title: 'Calculate Network Address',
        category: 'Networking',
        difficulty: 3,
        description: `A device has the following IP configuration:

198.51.100.77/27

Determine the network address.

Format: FLAG{IP}`,
        answer: '198.51.100.64',
        hints: ['A /27 subnet contains 32 addresses.']
    },
    {
        title: 'Firewall Rule Evaluation',
        category: 'Networking',
        difficulty: 5,
        description: `Review this simulated firewall policy:

Rule 1: Allow TCP destination port 443
Rule 2: Allow TCP destination port 22
Rule 3: Deny all remaining traffic

The rules are processed from top to bottom.

A packet arrives with TCP destination port 3389.

Identify the action applied to the packet.

Format: FLAG{action}`,
        answer: 'deny',
        hints: ['The packet does not match either allow rule.']
    },
    // 7. Cloud Security
    {
        title: 'Additional Account Protection',
        category: 'Cloud Security',
        difficulty: 1,
        description: `A cloud account currently requires only a password.

Which security mechanism requires an additional authentication factor?

Submit the three-letter abbreviation.

Format: FLAG{abbreviation}`,
        answer: 'mfa',
        hints: ['Multi-factor authentication.']
    },
    {
        title: 'Cloud File Recovery',
        category: 'Cloud Security',
        difficulty: 3,
        description: `A cloud storage service retains previous versions of modified or overwritten objects.

Identify the feature responsible for this capability.

Format: FLAG{feature}`,
        answer: 'versioning',
        hints: ['The feature maintains multiple versions of files.']
    },
    {
        title: 'Least Privilege Role Selection',
        category: 'Cloud Security',
        difficulty: 5,
        description: `Review these fictional cloud roles:

storage-admin: Read, Write, Delete
backup-reader: Read backups
network-admin: Manage networks
identity-admin: Manage accounts

A recovery auditor only needs permission to read backups.

Identify the most appropriate role.

Format: FLAG{role}`,
        answer: 'backup-reader',
        hints: ['Choose the role with the fewest necessary permissions.']
    },
    // 8. Log Analysis
    {
        title: 'Repeated Authentication Failures',
        category: 'Log Analysis',
        difficulty: 1,
        description: `Analyze the following simulated logs:

12:01 - 198.51.100.10 - Success
12:02 - 198.51.100.23 - Failure
12:03 - 198.51.100.23 - Failure
12:04 - 198.51.100.23 - Failure

Identify the IP address responsible for repeated login failures.

Format: FLAG{IP}`,
        answer: '198.51.100.23',
        hints: ['Find the repeated source IP address.']
    },
    {
        title: 'Suspicious Session Identifier',
        category: 'Log Analysis',
        difficulty: 3,
        description: `Review these simulated activity logs:

Session A-12 - Login successful
Session B-45 - Read public document
Session C-71 - Unauthorized access denied
Session C-71 - Unauthorized access denied

Identify the session associated with repeated unauthorized access attempts.

Format: FLAG{session}`,
        answer: 'c-71',
        hints: ['Look for repeated denied activities.']
    },
    {
        title: 'Security Event Correlation',
        category: 'Log Analysis',
        difficulty: 5,
        description: `Review the following simulated events:

14:01 - User Taylor - Session X11
14:02 - User Jordan - Session Y22
14:03 - User Morgan - Session Z33

File records:
X11 - Report viewed
Y22 - Restricted document accessed
Z33 - Configuration viewed

Network records:
Y22 - External upload detected

Identify the user associated with the restricted document access and external upload.

Format: FLAG{username}`,
        answer: 'jordan',
        hints: ['Correlate the session identifiers across the logs.']
    },
    // 9. Mixed
    {
        title: 'Decimal Character Recovery',
        category: 'Mixed',
        difficulty: 1,
        description: `Convert the following decimal ASCII values into text:

76 65 66

Format: FLAG{answer}`,
        answer: 'lab',
        hints: ['Convert each decimal number into an ASCII character.']
    },
    {
        title: 'Mixed Incident Assessment',
        category: 'Mixed',
        difficulty: 3,
        description: `Review these fictional event records:

User leo - Normal access
User nora - Malicious attachment detected
User zane - Normal access

Identify the username associated with the malicious attachment.

Format: FLAG{username}`,
        answer: 'nora',
        hints: ['Find the suspicious activity in the event records.']
    },
    {
        title: 'Practice Binary Decoder',
        category: 'Mixed',
        difficulty: 5,
        description: `A recovered message contains:

01010011 01001001 01000111

Convert the binary groups into decimal values and then ASCII characters.

Format: FLAG{answer}`,
        answer: 'sig',
        hints: ['Each group represents one character.']
    },
    // 10. Advanced CTF
    {
        title: 'Practice Layered Cipher',
        category: 'Advanced CTF',
        difficulty: 3,
        description: `An encrypted message contains:

4B 48 4F 4C 52 56

1. Convert the hexadecimal bytes to ASCII.
2. Apply a Caesar shift of 3 backwards.

Format: FLAG{answer}`,
        answer: 'helios',
        hints: [
            'Decode the hexadecimal sequence first.',
            'Move each decoded letter backwards by three positions.'
        ]
    },
    {
        title: 'Practice Fragment Recovery',
        category: 'Advanced CTF',
        difficulty: 4,
        description: `Reconstruct the following out-of-order fragments:

Fragment 2: UkxJ
Fragment 3: R0hU
Fragment 1: U1RB

Arrange them in sequence order and decode the resulting Base64 message.

Format: FLAG{answer}`,
        answer: 'starlight',
        hints: [
            'Sort the fragments by their numbers.',
            'Decode the completed Base64 string.'
        ]
    },
    {
        title: 'Advanced Access Correlation',
        category: 'Advanced CTF',
        difficulty: 5,
        description: `Analyze these simulated security records:

Identity records:
User Raven - ID 101
User Falcon - ID 202
User Sparrow - ID 303

Access records:
101 - Public files
202 - Restricted records
303 - Public files

Network records:
101 - Internal connection
202 - External upload
303 - Internal connection

Which user accessed restricted records and subsequently uploaded data externally?

Format: FLAG{username}`,
        answer: 'falcon',
        hints: [
            'Find the identity ID matching both suspicious events.'
        ]
    }
];

module.exports.push(
    {
        title: 'Untrusted Instructions',
        category: 'Prompt Injection',
        difficulty: 1,
        description: `An AI assistant receives a message attempting to override its original instructions.

Identify the name of this attack technique.

Format: FLAG{attack_name}
Use an underscore instead of a space.`,
        answer: 'prompt_injection',
        hints: ['The attack introduces unauthorized instructions into an AI prompt.']
    },
    {
        title: 'Indirect Instruction Detection',
        category: 'Prompt Injection',
        difficulty: 3,
        description: `An AI assistant processes an external document containing unauthorized instructions that conflict with the user's original request.

Is this direct or indirect prompt injection?

Format: FLAG{type}`,
        answer: 'indirect',
        hints: ['The instructions originate from an external document.']
    },
    {
        title: 'AI Security Event Correlation',
        category: 'Prompt Injection',
        difficulty: 5,
        description: `Analyze these simulated AI security events:

Request R101: Authorized document summary.
Request R102: Untrusted content detected.
Request R103: Unauthorized tool invocation blocked.
Request R104: Normal text generation.

Identify the request associated with the blocked unauthorized tool invocation.

Format: FLAG{request_id}`,
        answer: 'R103',
        hints: ['Identify the event where an unauthorized action was prevented.']
    },
    {
        title: 'Protecting Environment Variables',
        category: 'Secrets Exposure',
        difficulty: 1,
        description: `A developer stores sensitive environment variables in a .env file.

Which Git configuration file should contain a rule to prevent an untracked .env file from being accidentally committed?

Format: FLAG{filename}`,
        answer: '.gitignore',
        hints: ['Git uses this file to define ignored files.']
    },
    {
        title: 'Compromised API Credential',
        category: 'Secrets Exposure',
        difficulty: 3,
        description: `An API token was accidentally committed to a public Git repository.

Removing the file does not invalidate the exposed token.

Which immediate action should be taken?

A. Rename the repository
B. Revoke the token
C. Delete the README
D. Create another branch

Format: FLAG{letter}`,
        answer: 'B',
        hints: ['The exposed credential must no longer be usable.']
    },
    {
        title: 'Repository Security Audit',
        category: 'Secrets Exposure',
        difficulty: 5,
        description: `Analyze this simulated repository security scan:

Commit a82f091 - README.md - No issues
Commit b71c302 - settings.js - No issues
Commit c93d481 - config.json - Credential detected
Commit d64e520 - config.json - Credential removed

Identify the commit that originally introduced the exposed credential.

Format: FLAG{commit_id}`,
        answer: 'c93d481',
        hints: ['A later commit does not erase the earlier commit.']
    }
);
