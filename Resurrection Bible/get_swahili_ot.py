#!/usr/bin/env python3
"""
Script to help acquire Swahili Old Testament Bible data
Options:
1. Download from Bible.com API (if available)
2. Download from other public Bible APIs
3. Create a placeholder with OT book structure
"""

import json
import os
from pathlib import Path

# Swahili OT book names (in order) with English equivalents
SWAHILI_OT_BOOKS = {
    "Mwanzo": "Genesis",
    "Kutoka": "Exodus",
    "Walawi": "Leviticus",
    "Hesabu": "Numbers",
    "Kumbumbumzi": "Deuteronomy",
    "Yoshua": "Joshua",
    "Waamuzi": "Judges",
    "Ruthi": "Ruth",
    "1 Samweli": "1 Samuel",
    "2 Samweli": "2 Samuel",
    "1 Wafalme": "1 Kings",
    "2 Wafalme": "2 Kings",
    "1 Kumbukumbu": "1 Chronicles",
    "2 Kumbukumbu": "2 Chronicles",
    "Ezra": "Ezra",
    "Nehemia": "Nehemiah",
    "Esteri": "Esther",
    "Ayubu": "Job",
    "Zaburi": "Psalms",
    "Mithali": "Proverbs",
    "Mwangaza": "Ecclesiastes",
    "Wimbo wa Wimbo": "Song of Solomon",
    "Isaya": "Isaiah",
    "Yeremia": "Jeremiah",
    "Machozi ya Yeremia": "Lamentations",
    "Ezekieli": "Ezekiel",
    "Danieli": "Daniel",
    "Hosea": "Hosea",
    "Yoeli": "Joel",
    "Amosi": "Amos",
    "Obadiya": "Obadiah",
    "Yona": "Jonah",
    "Mika": "Micah",
    "Nahamu": "Nahum",
    "Habakuku": "Habakkuk",
    "Sefanya": "Zephaniah",
    "Haggai": "Haggai",
    "Zekaria": "Zechariah",
    "Malakia": "Malachi",
}

def try_download_from_api():
    """Try to download Swahili OT from public Bible API"""
    print("🔍 Available remote sources for Swahili Bible data:\n")
    print("  • Bible.com - Full Swahili Bible available")
    print("  • Bible Gateway - Multiple Swahili translations")
    print("  • GitHub scrollmapper/bible_databases - Community maintained")
    print("  • DailyBread & YouVersion - Online Bible readers")
    print("\n  ℹ️ Note: Manual download/export needed (will implement API key support later)")


def create_placeholder_ot():
    """
    Create a placeholder OT structure with book information.
    Users can manually fill in verses or import from another source.
    """
    print("\n📝 Creating placeholder Swahili OT structure...")
    
    placeholder_data = {}
    
    for swahili_name, english_name in SWAHILI_OT_BOOKS.items():
        placeholder_data[swahili_name] = {
            "1": {
                "1": f"[Placeholder: {english_name} 1:1 - Swahili text not yet available. Please import from a Swahili Bible source.]"
            }
        }
    
    return placeholder_data

def print_instructions():
    """Print instructions for obtaining Swahili OT"""
    print("\n" + "="*70)
    print("📖 HOW TO OBTAIN SWAHILI OLD TESTAMENT")
    print("="*70)
    
    print("\n✅ OPTION 1: Use an Online Bible Reader")
    print("-" * 70)
    print("1. Go to Bible.com or Bible Gateway")
    print("2. Search for 'Swahili Bible' or 'Biblia Takatifu Swahili'")
    print("3. Export or copy the text and format as JSON")
    print("   Structure: { 'BookName': { '1': { '1': 'verse text', '2': '...', ... } } }")
    
    print("\n✅ OPTION 2: Download from GitHub")
    print("-" * 70)
    print("1. Visit: https://github.com/scrollmapper/bible_databases")
    print("2. Check 'sources' and 'formats' folders for Swahili Bible")
    print("3. Download and place in: Downloads/bible-versions-main/versions/sw/")
    
    print("\n✅ OPTION 3: Use Wikisource or Public Domain Sources")
    print("-" * 70)
    print("1. Check: https://sw.wikisource.org")
    print("2. Look for complete Swahili Bible text")
    print("3. Parse and convert to JSON format")
    
    print("\n✅ OPTION 4: Create Bilingual Version")
    print("-" * 70)
    print("1. Keep the Swahili NT as-is")
    print("2. Create a configuration to show only NT for Swahili")
    print("3. Offer English versions for OT reading")
    
    print("\n" + "="*70)
    print("📌 FILE LOCATIONS")
    print("="*70)
    print(f"Current: {os.path.abspath('.')}")
    print(f"NT File: c:\\Users\\Alvin Handro\\Downloads\\bible-versions-main\\versions\\sw\\SWAHILI NT.json")
    print(f"Output Directory: c:\\Users\\Public\\Resurrection Bible\\")
    print("\n")

def main():
    print("╔" + "═"*68 + "╗")
    print("║" + " "*15 + "SWAHILI BIBLE ACQUISITION HELPER" + " "*21 + "║")
    print("╚" + "═"*68 + "╝")
    
    print("\nCurrent Status:")
    print("✓ Swahili NT (New Testament) - Available")
    print("✗ Swahili OT (Old Testament) - NOT FOUND")
    
    try_download_from_api()
    
    print_instructions()
    
    # Create placeholder
    print("\n💾 Creating placeholder OT structure...")
    placeholder = create_placeholder_ot()
    placeholder_path = r"c:\Users\Alvin Handro\Downloads\bible-versions-main\bible-versions-main\versions\sw\SWAHILI OT PLACEHOLDER.json"
    
    os.makedirs(os.path.dirname(placeholder_path), exist_ok=True)
    
    with open(placeholder_path, 'w', encoding='utf-8') as f:
        json.dump(placeholder, f, ensure_ascii=False, indent=2)
    
    print(f"✓ Placeholder created: {placeholder_path}")
    
    print("\n🎯 NEXT STEPS:")
    print("1. Find a Swahili OT source from options above")
    print("2. Place the JSON file in: Downloads/bible-versions-main/versions/sw/")
    print("3. Optionally name it: SWAHILI OT.json")
    print("4. Run the conversion script to integrate it")
    print("5. The app will automatically combine NT + OT")

if __name__ == '__main__':
    main()
