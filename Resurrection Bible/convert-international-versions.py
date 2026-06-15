import json
import os
import re

# Paths to Bible version folders
base_path = r"C:\Users\Alvin Handro\Downloads\bible-versions-main\bible-versions-main\versions"
output_file = r"C:\Users\Public\BibleSearchApp\international-bible-data.js"

# Language folders and their files
language_folders = {
    'af': ['AFRIKAANS PWL.json'],
    'ar': ['ARABIC_ SMITH & VAN DYKE.json'],
    'bar': ['BAVARIAN.json'],
    'bg': ['BULGARIAN.json'],
    'cs': ['CZECH BKR.json'],
    'da': ['DANISH.json'],
    'de': ['GERMAN_ LUTHER (1912).json', 'GERMAN_ MODERNIZED.json', 'GERMAN_ TEXTBIBEL (1899).json'],
    'el': [
        'GREEK NT_ TISCHENDORF 8TH ED. - TRANSLITERATED.json',
        'GREEK ORTHODOX CHURCH 1904.json',
        'NESTLE GREEK NEW TESTAMENT 1904 - TRANSLITERATED.json',
        'NESTLE GREEK NEW TESTAMENT 1904.json',
        'RP BYZANTINE MAJORITY TEXT 2005.json',
        "SCRIVENER'S TEXTUS RECEPTUS (1894) - TRANSLITERATED.json",
        "SCRIVENER'S TEXTUS RECEPTUS 1894.json",
        'STEPHANUS TEXTUS RECEPTUS 1550.json',
        'STEPHENS TEXTUS RECEPTUS (1550) - TRANSLITERATED.json',
        "SWETE'S SEPTUAGINT.json",
        'TISCHENDORF 8TH EDITION.json',
        'WESTCOTT AND HORT 1881 - TRANSLITERATED.json',
        'WESTCOTT AND HORT 1881.json'
    ],
    'eo': ['ESPERANTO.json'],
    'es': [
        'LA BIBLIA DE LAS AMÉRICAS.json',
        'LA NUEVA BIBLIA DE LOS HISPANOS.json',
        'REINA VALERA 1909.json',
        'REINA VALERA GÓMEZ.json',
        'SAGRADAS ESCRITURAS 1569.json',
        'TAGALOG_ ANG DATING BIBLIA (1905).json'
    ],
    'eu': ['BASQUE (NAVARRO-LABOURDIN)_ NT.json'],
    'fi': ['FINNISH_ BIBLE (1776).json'],
    'fr': ['FRENCH_ DARBY.json', 'FRENCH_ LOUIS SEGOND (1910).json', 'FRENCH_ MARTIN (1744).json'],
    'he': ['ALEPPO CODEX.json', 'WESTMINSTER LENINGRAD CODEX.json', 'WLC (CONSONANTS ONLY).json'],
    'hr': ['CROATIAN BIBLE.json'],
    'hu': ['HUNGARIAN_ KAROLI.json'],
    'hy': ['ARMENIAN (WESTERN)_ NT.json'],
    'id': ['INDONESIAN - TERJEMAHAN LAMA (TL).json'],
    'it': ['ITALIAN_ GIOVANNI DIODATI BIBLE (1649).json', 'ITALIAN_ RIVEDUTA BIBLE (1927).json'],
    'ko': ['KOREAN.json'],
    'la': ['LATIN_ VULGATA CLEMENTINA.json'],
    'lt': ['LITHUANIAN.json'],
    'lv': ['LATVIAN NEW TESTAMENT.json'],
    'mi': ['MAORI.json'],
    'nl': ['DUTCH STATEN VERTALING.json'],
    'no': ['NORWEGIAN_ DET NORSK BIBELSELSKAP (1930).json'],
    'pt': ['BÍBLIA KING JAMES ATUALIZADA PORTUGUÊS.json', 'PORTUGESE BIBLE.json'],
    'ro': ['ROMANIAN_ CORNILESCU.json'],
    'ru': ['RUSSIAN KOI8R.json', 'RUSSIAN_ SYNODAL TRANSLATION (1876).json'],
    'sq': ['ALBANIAN.json'],
    'sv': ['SWEDISH (1917).json'],
    'sw': [
        'SWAHILI OT.json',           # Full OT (if available)
        'SWAHILI OT PLACEHOLDER.json',  # Placeholder OT (fallback)
        'SWAHILI NT.json'             # NT (always available)
    ],
    'th': ['THAI_ FROM KJV.json'],
    'tr': ['TURKISH.json'],
    'uk': ['UKRAINIAN_ NT.json'],
    'und': ['KABYLE_ NT.json', 'TAWALLAMAT TAMAJAQ NT.json'],
    'vi': ['VIETNAMESE (1934).json'],
    'zh': [
        'CHINESE BIBLE_ UNION (SIMPLIFIED).json',
        'CHINESE BIBLE_ UNION (TRADITIONAL).json',
        '中文标准译本 (CSB SIMPLIFIED).json',
        '中文標準譯本 (CSB TRADITIONAL).json',
        '现代标点和合本 (CUVMP SIMPLIFIED).json',
        '現代標點和合本 (CUVMP TRADITIONAL).json'
    ]
}

# Version name mapping for cleaner names
version_names = {
    'AFRIKAANS PWL': 'Afrikaans PWL',
    'ARABIC_ SMITH & VAN DYKE': 'Arabic (Smith & Van Dyke)',
    'BAVARIAN': 'Bavarian',
    'BULGARIAN': 'Bulgarian',
    'CZECH BKR': 'Czech BKR',
    'DANISH': 'Danish',
    'GERMAN_ LUTHER (1912)': 'German Luther 1912',
    'GERMAN_ MODERNIZED': 'German Modernized',
    'GERMAN_ TEXTBIBEL (1899)': 'German Textbibel 1899',
    'GREEK NT_ TISCHENDORF 8TH ED. - TRANSLITERATED': 'Greek Tischendorf (Transliterated)',
    'GREEK ORTHODOX CHURCH 1904': 'Greek Orthodox 1904',
    'NESTLE GREEK NEW TESTAMENT 1904 - TRANSLITERATED': 'Nestle Greek NT (Transliterated)',
    'NESTLE GREEK NEW TESTAMENT 1904': 'Nestle Greek NT 1904',
    'RP BYZANTINE MAJORITY TEXT 2005': 'Byzantine Majority Text 2005',
    "SCRIVENER'S TEXTUS RECEPTUS (1894) - TRANSLITERATED": 'Scrivener TR (Transliterated)',
    "SCRIVENER'S TEXTUS RECEPTUS 1894": 'Scrivener TR 1894',
    'STEPHANUS TEXTUS RECEPTUS 1550': 'Stephanus TR 1550',
    'STEPHENS TEXTUS RECEPTUS (1550) - TRANSLITERATED': 'Stephanus TR (Transliterated)',
    "SWETE'S SEPTUAGINT": "Swete's Septuagint",
    'TISCHENDORF 8TH EDITION': 'Tischendorf 8th Edition',
    'WESTCOTT AND HORT 1881 - TRANSLITERATED': 'Westcott-Hort (Transliterated)',
    'WESTCOTT AND HORT 1881': 'Westcott-Hort 1881',
    'ESPERANTO': 'Esperanto',
    'LA BIBLIA DE LAS AMÉRICAS': 'La Biblia de las Américas',
    'LA NUEVA BIBLIA DE LOS HISPANOS': 'Nueva Biblia de los Hispanos',
    'REINA VALERA 1909': 'Reina Valera 1909',
    'REINA VALERA GÓMEZ': 'Reina Valera Gómez',
    'SAGRADAS ESCRITURAS 1569': 'Sagradas Escrituras 1569',
    'TAGALOG_ ANG DATING BIBLIA (1905)': 'Tagalog (Ang Dating Biblia)',
    'BASQUE (NAVARRO-LABOURDIN)_ NT': 'Basque NT',
    'FINNISH_ BIBLE (1776)': 'Finnish 1776',
    'FRENCH_ DARBY': 'French Darby',
    'FRENCH_ LOUIS SEGOND (1910)': 'French Louis Segond 1910',
    'FRENCH_ MARTIN (1744)': 'French Martin 1744',
    'ALEPPO CODEX': 'Hebrew Aleppo Codex',
    'WESTMINSTER LENINGRAD CODEX': 'Hebrew Westminster Leningrad',
    'WLC (CONSONANTS ONLY)': 'Hebrew WLC (Consonants)',
    'CROATIAN BIBLE': 'Croatian',
    'HUNGARIAN_ KAROLI': 'Hungarian Károli',
    'ARMENIAN (WESTERN)_ NT': 'Armenian Western NT',
    'INDONESIAN - TERJEMAHAN LAMA (TL)': 'Indonesian (Terjemahan Lama)',
    'ITALIAN_ GIOVANNI DIODATI BIBLE (1649)': 'Italian Diodati 1649',
    'ITALIAN_ RIVEDUTA BIBLE (1927)': 'Italian Riveduta 1927',
    'KOREAN': 'Korean',
    'LATIN_ VULGATA CLEMENTINA': 'Latin Vulgata Clementina',
    'LITHUANIAN': 'Lithuanian',
    'LATVIAN NEW TESTAMENT': 'Latvian NT',
    'MAORI': 'Maori',
    'DUTCH STATEN VERTALING': 'Dutch Staten Vertaling',
    'NORWEGIAN_ DET NORSK BIBELSELSKAP (1930)': 'Norwegian 1930',
    'BÍBLIA KING JAMES ATUALIZADA PORTUGUÊS': 'Portuguese KJA',
    'PORTUGESE BIBLE': 'Portuguese',
    'ROMANIAN_ CORNILESCU': 'Romanian Cornilescu',
    'RUSSIAN KOI8R': 'Russian KOI8R',
    'RUSSIAN_ SYNODAL TRANSLATION (1876)': 'Russian Synodal 1876',
    'ALBANIAN': 'Albanian',
    'SWEDISH (1917)': 'Swedish 1917',
    'SWAHILI OT': 'Swahili',         # Full OT (merged into Swahili version)
    'SWAHILI OT PLACEHOLDER': 'Swahili',  # Placeholder OT (merged into Swahili version)
    'SWAHILI NT': 'Swahili',         # NT (merged into Swahili version)
    'THAI_ FROM KJV': 'Thai (from KJV)',
    'TURKISH': 'Turkish',
    'UKRAINIAN_ NT': 'Ukrainian NT',
    'KABYLE_ NT': 'Kabyle NT',
    'TAWALLAMAT TAMAJAQ NT': 'Tamajaq NT',
    'VIETNAMESE (1934)': 'Vietnamese 1934',
    'CHINESE BIBLE_ UNION (SIMPLIFIED)': 'Chinese Union (Simplified)',
    'CHINESE BIBLE_ UNION (TRADITIONAL)': 'Chinese Union (Traditional)',
    '中文标准译本 (CSB SIMPLIFIED)': 'Chinese CSB (Simplified)',
    '中文標準譯本 (CSB TRADITIONAL)': 'Chinese CSB (Traditional)',
    '现代标点和合本 (CUVMP SIMPLIFIED)': 'Chinese CUVMP (Simplified)',
    '現代標點和合本 (CUVMP TRADITIONAL)': 'Chinese CUVMP (Traditional)'
}

all_verses = []
version_counts = {}

def get_version_name(filename):
    """Get clean version name from filename"""
    name = filename.replace('.json', '')
    return version_names.get(name, name)

def convert_book_name(book_name):
    """Convert book names to standard format"""
    book_mapping = {
        '1 samuel': '1 Samuel', '2 samuel': '2 Samuel',
        '1 kings': '1 Kings', '2 kings': '2 Kings',
        '1 chronicles': '1 Chronicles', '2 chronicles': '2 Chronicles',
        '1 corinthians': '1 Corinthians', '2 corinthians': '2 Corinthians',
        '1 thessalonians': '1 Thessalonians', '2 thessalonians': '2 Thessalonians',
        '1 timothy': '1 Timothy', '2 timothy': '2 Timothy',
        '1 peter': '1 Peter', '2 peter': '2 Peter',
        '1 john': '1 John', '2 john': '2 John', '3 john': '3 John',
        'song of solomon': 'Song of Solomon', 'song of songs': 'Song of Solomon',
        'psalms': 'Psalms', 'psalm': 'Psalms',
        'proverbs': 'Proverbs',
        'ecclesiastes': 'Ecclesiastes',
        'lamentations': 'Lamentations',
        'ezekiel': 'Ezekiel',
        'daniel': 'Daniel',
        'hosea': 'Hosea', 'joel': 'Joel', 'amos': 'Amos',
        'obadiah': 'Obadiah', 'jonah': 'Jonah', 'micah': 'Micah',
        'nahum': 'Nahum', 'habakkuk': 'Habakkuk', 'zephaniah': 'Zephaniah',
        'haggai': 'Haggai', 'zechariah': 'Zechariah', 'malachi': 'Malachi',
        'matthew': 'Matthew', 'mark': 'Mark', 'luke': 'Luke', 'john': 'John',
        'acts': 'Acts', 'romans': 'Romans', 'galatians': 'Galatians',
        'ephesians': 'Ephesians', 'philippians': 'Philippians', 'colossians': 'Colossians',
        'titus': 'Titus', 'philemon': 'Philemon', 'hebrews': 'Hebrews',
        'james': 'James', 'jude': 'Jude', 'revelation': 'Revelation',
        'genesis': 'Genesis', 'exodus': 'Exodus', 'leviticus': 'Leviticus',
        'numbers': 'Numbers', 'deuteronomy': 'Deuteronomy', 'joshua': 'Joshua',
        'judges': 'Judges', 'ruth': 'Ruth', 'ezra': 'Ezra',
        'nehemiah': 'Nehemiah', 'esther': 'Esther', 'job': 'Job',
        'isaiah': 'Isaiah', 'jeremiah': 'Jeremiah',
    }
    lower = book_name.lower().strip()
    return book_mapping.get(lower, book_name.title())

print("Starting conversion of international Bible versions...")

for lang, files in language_folders.items():
    folder_path = os.path.join(base_path, lang)
    if not os.path.exists(folder_path):
        print(f"Warning: Folder not found: {folder_path}")
        continue
    
    for filename in files:
        file_path = os.path.join(folder_path, filename)
        if not os.path.exists(file_path):
            print(f"Warning: File not found: {file_path}")
            continue
        
        version_name = get_version_name(filename)
        print(f"Processing: {version_name}")
        
        try:
            with open(file_path, 'r', encoding='utf-8') as f:
                data = json.load(f)
            
            verse_count = 0
            
            # Handle different JSON structures
            if isinstance(data, dict):
                # Structure: { "book": { "chapter": { "verse": "text" } } }
                for book, chapters in data.items():
                    if isinstance(chapters, dict):
                        for chapter, verses in chapters.items():
                            if isinstance(verses, dict):
                                for verse, text in verses.items():
                                    if text and isinstance(text, str):
                                        book_name = convert_book_name(book)
                                        all_verses.append({
                                            'book': book_name,
                                            'chapter': int(chapter) if chapter.isdigit() else chapter,
                                            'verse': int(verse) if str(verse).isdigit() else verse,
                                            'text': text.strip(),
                                            'version': version_name
                                        })
                                        verse_count += 1
            elif isinstance(data, list):
                # Structure: [ { "book": "...", "chapter": 1, "verse": 1, "text": "..." } ]
                for item in data:
                    if isinstance(item, dict) and 'text' in item:
                        book_name = convert_book_name(item.get('book', 'Unknown'))
                        all_verses.append({
                            'book': book_name,
                            'chapter': item.get('chapter', 1),
                            'verse': item.get('verse', 1),
                            'text': item.get('text', '').strip(),
                            'version': version_name
                        })
                        verse_count += 1
            
            version_counts[version_name] = verse_count
            print(f"  Added {verse_count} verses")
            
        except Exception as e:
            print(f"Error processing {filename}: {e}")

# Write output
print(f"\nWriting {len(all_verses)} total verses to output file...")

with open(output_file, 'w', encoding='utf-8') as f:
    f.write('// International Bible Data - Auto-generated\n')
    f.write(f'// Contains {len(all_verses)} verses from {len(version_counts)} versions\n')
    f.write('// Versions: ' + ', '.join(sorted(version_counts.keys())) + '\n\n')
    f.write('const internationalBibleData = ')
    json.dump(all_verses, f, ensure_ascii=False, indent=None)
    f.write(';\n')

print("\n=== Conversion Summary ===")
print(f"Total verses: {len(all_verses)}")
print(f"Total versions: {len(version_counts)}")
print("\nVerses per version:")
for version, count in sorted(version_counts.items()):
    print(f"  {version}: {count}")

print(f"\nOutput written to: {output_file}")
