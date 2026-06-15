import json
import os
import re
import gzip
import base64
from pathlib import Path
import sys

"""
Optimized Additional Bible Versions Converter
Creates chunked, compressed JSON files for fast lazy-loading of additional Bible versions
"""

# Paths
input_file = r"C:\Users\Public\Resurrection Bible\additional-bible-data.js"
www_folder = r"C:\Users\Public\Resurrection Bible\www\versions"
manifest_file = r"C:\Users\Public\Resurrection Bible\www\additional-version-manifest.js"

# Ensure output folder exists
Path(www_folder).mkdir(parents=True, exist_ok=True)

def extract_versions_from_js_file():
    """Extract all Bible versions from the additional-bible-data.js file using streaming parsing"""
    print("Reading additional-bible-data.js...")

    versions_data = {}
    current_verse = None
    brace_count = 0
    in_string = False
    string_char = None
    escaped = False

    with open(input_file, 'r', encoding='utf-8') as f:
        content = f.read()

    # Remove JavaScript wrapper
    start_idx = content.find('[')
    end_idx = content.rfind(']')
    if start_idx == -1 or end_idx == -1:
        raise ValueError("Could not find JSON array in file")

    json_content = content[start_idx:end_idx+1]

    # Parse JSON in chunks to avoid memory issues
    print("Parsing JSON data in chunks...")

    # Simple JSON parser for this specific format
    verses = []
    verse_buffer = ""
    brace_depth = 0

    i = 0
    while i < len(json_content):
        char = json_content[i]

        if char == '"' and not escaped:
            in_string = not in_string
            if in_string:
                string_char = '"'
            else:
                string_char = None
        elif char == '\\' and in_string:
            escaped = not escaped
        elif not in_string:
            if char == '{':
                brace_depth += 1
                if brace_depth == 1:
                    verse_buffer = "{"
            elif char == '}':
                brace_depth -= 1
                verse_buffer += char
                if brace_depth == 0:
                    # End of verse object
                    try:
                        verse = json.loads(verse_buffer)
                        version = verse.get('version', 'Unknown')
                        if version not in versions_data:
                            versions_data[version] = []
                        versions_data[version].append(verse)
                        verse_buffer = ""
                    except json.JSONDecodeError as e:
                        print(f"Warning: Could not parse verse: {e}")
                        verse_buffer = ""
            elif brace_depth > 0:
                verse_buffer += char

        if char != '\\':
            escaped = False

        i += 1

    print(f"Found {len(versions_data)} versions:")
    for version in sorted(versions_data.keys()):
        count = len(versions_data[version])
        print(f"  {version}: {count:,} verses")

    return versions_data

def create_manifest(versions_data):
    """Create a manifest file with metadata for all versions"""
    print("Creating manifest...")

    manifest = {}
    total_verses = 0

    for version_name, verses in versions_data.items():
        # Create a safe filename
        safe_name = re.sub(r'[^\w\-_\.]', '_', version_name.lower().replace(' ', '_'))

        manifest[version_name] = {
            'fileName': f'{safe_name}.json.gz.b64',
            'verseCount': len(verses),
            'language': detect_language(version_name),
            'size': 'unknown'  # Will be updated after compression
        }
        total_verses += len(verses)

    # Write manifest
    with open(manifest_file, 'w', encoding='utf-8') as f:
        f.write('// Additional Bible Versions Manifest\n')
        f.write('// Auto-generated - do not edit manually\n\n')
        f.write('const ADDITIONAL_VERSION_MANIFEST = ')
        json.dump(manifest, f, indent=2, ensure_ascii=False)
        f.write(';\n\n')
        f.write(f'// Total: {len(manifest)} versions, {total_verses:,} verses\n')

    print(f"Manifest created with {len(manifest)} versions")
    return manifest

def detect_language(version_name):
    """Detect language from version name"""
    version_lower = version_name.lower()

    if 'latin' in version_lower or 'vulgate' in version_lower:
        return 'la'
    elif 'hebrew' in version_lower:
        return 'he'
    elif 'greek' in version_lower:
        return 'el'
    elif 'spanish' in version_lower or 'reina' in version_lower:
        return 'es'
    elif 'french' in version_lower:
        return 'fr'
    elif 'german' in version_lower:
        return 'de'
    elif 'italian' in version_lower:
        return 'it'
    elif 'portuguese' in version_lower:
        return 'pt'
    elif 'dutch' in version_lower:
        return 'nl'
    elif 'russian' in version_lower:
        return 'ru'
    elif 'chinese' in version_lower:
        return 'zh'
    elif 'korean' in version_lower:
        return 'ko'
    elif 'japanese' in version_lower:
        return 'ja'
    elif 'arabic' in version_lower:
        return 'ar'
    else:
        return 'en'  # Default to English

def compress_and_save_version(version_name, verses, manifest):
    """Compress and save a single version"""
    safe_name = re.sub(r'[^\w\-_\.]', '_', version_name.lower().replace(' ', '_'))
    output_file = os.path.join(www_folder, f'{safe_name}.json.gz.b64')

    print(f"Compressing {version_name} ({len(verses):,} verses)...")

    # Convert to JSON
    json_data = json.dumps(verses, ensure_ascii=False, separators=(',', ':'))

    # Compress with gzip
    compressed = gzip.compress(json_data.encode('utf-8'))

    # Base64 encode
    b64_data = base64.b64encode(compressed).decode('ascii')

    # Save
    with open(output_file, 'w', encoding='ascii') as f:
        f.write(b64_data)

    # Update manifest with size
    file_size = len(b64_data)
    manifest[version_name]['size'] = file_size

    print(f"  Saved {output_file} ({file_size:,} bytes)")

def main():
    try:
        # Extract versions
        versions_data = extract_versions_from_js_file()

        # Create manifest
        manifest = create_manifest(versions_data)

        # Compress and save each version
        for version_name, verses in versions_data.items():
            compress_and_save_version(version_name, verses, manifest)

        # Update manifest with final sizes
        with open(manifest_file, 'w', encoding='utf-8') as f:
            f.write('// Additional Bible Versions Manifest\n')
            f.write('// Auto-generated - do not edit manually\n\n')
            f.write('const ADDITIONAL_VERSION_MANIFEST = ')
            json.dump(manifest, f, indent=2, ensure_ascii=False)
            f.write(';\n\n')
            total_versions = len(manifest)
            total_verses = sum(v['verseCount'] for v in manifest.values())
            total_size = sum(v['size'] for v in manifest.values() if isinstance(v['size'], int))
            f.write(f'// Total: {total_versions} versions, {total_verses:,} verses, {total_size:,} bytes\n')

        print("\n✅ Additional Bible versions conversion complete!")
        print(f"   {total_versions} versions processed")
        print(f"   {total_verses:,} total verses")
        print(f"   {total_size:,} bytes compressed data")

    except Exception as e:
        print(f"❌ Error: {e}")
        sys.exit(1)

if __name__ == '__main__':
    main()