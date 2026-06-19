import time
import urllib.request
import xml.etree.ElementTree as ET
from flask import Flask, jsonify, render_template, request
from bs4 import BeautifulSoup

app = Flask(__name__)

# Cache structure
cache = {
    'updates': None,
    'last_updated': 0
}
CACHE_DURATION_SECONDS = 600  # 10 minutes cache

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"

def fetch_and_parse_feed():
    try:
        # Fetch xml feed with a user-agent to avoid potential bot blocks
        req = urllib.request.Request(
            FEED_URL, 
            headers={'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}
        )
        with urllib.request.urlopen(req, timeout=15) as response:
            xml_data = response.read()
            
        root = ET.fromstring(xml_data)
        ns = {'atom': 'http://www.w3.org/2005/Atom'}
        
        parsed_updates = []
        
        for entry in root.findall('atom:entry', ns):
            date_str = entry.find('atom:title', ns)
            date_str = date_str.text.strip() if date_str is not None else "Unknown Date"
            
            updated_str = entry.find('atom:updated', ns)
            updated_str = updated_str.text.strip() if updated_str is not None else ""
            
            content_node = entry.find('atom:content', ns)
            content_html = content_node.text if content_node is not None else ""
            
            if not content_html:
                continue
                
            soup = BeautifulSoup(content_html, 'html.parser')
            
            # We group the elements under each <h3>
            current_type = "Update"
            current_elements = []
            
            # Helper function to flush parsed content to the list
            def add_update(type_name, elements):
                if not elements:
                    return
                html_content = "".join(str(el) for el in elements).strip()
                # Extract clean text for tweeting
                txt_soup = BeautifulSoup(html_content, 'html.parser')
                text_content = txt_soup.get_text(separator=' ').strip()
                
                # Format type for badges
                formatted_type = type_name.capitalize()
                
                parsed_updates.append({
                    'id': f"{date_str.replace(' ', '_')}_{formatted_type}_{len(parsed_updates)}",
                    'date': date_str,
                    'timestamp': updated_str,
                    'type': formatted_type,
                    'html': html_content,
                    'text': text_content
                })

            for child in soup.children:
                if child.name == 'h3':
                    # Flush the previous section
                    add_update(current_type, current_elements)
                    # Start a new section
                    current_type = child.get_text().strip()
                    current_elements = []
                elif child.name is not None:
                    current_elements.append(child)
            
            # Flush the final section of this entry
            add_update(current_type, current_elements)
            
        cache['updates'] = parsed_updates
        cache['last_updated'] = time.time()
        return parsed_updates, None
    except Exception as e:
        print("Error fetching/parsing feed:", e)
        return None, str(e)

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/updates')
def get_updates():
    force_refresh = request.args.get('refresh', 'false').lower() == 'true'
    now = time.time()
    
    # Return cached data if available and fresh, unless forced refresh
    if not force_refresh and cache['updates'] and (now - cache['last_updated'] < CACHE_DURATION_SECONDS):
        return jsonify({
            'success': True,
            'source': 'cache',
            'last_updated': cache['last_updated'],
            'updates': cache['updates']
        })
        
    updates, err = fetch_and_parse_feed()
    if err:
        # If fetch fails but we have cached updates, fall back to cache
        if cache['updates']:
            return jsonify({
                'success': True,
                'source': 'cache_fallback',
                'error_fallback': err,
                'last_updated': cache['last_updated'],
                'updates': cache['updates']
            })
        return jsonify({
            'success': False,
            'error': err
        }), 500
        
    return jsonify({
        'success': True,
        'source': 'network',
        'last_updated': cache['last_updated'],
        'updates': updates
    })

if __name__ == '__main__':
    app.run(debug=True, host='0.0.0.0', port=5000)
