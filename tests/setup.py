"""Initialize ONLY the disposable loopback container before installing the plugin."""
from pathlib import Path
import secrets, json, urllib.request
base = 'http://127.0.0.1:18096/'
headers = {'Content-Type':'application/json', 'Authorization':'MediaBrowser Client="EasySubs lab", Device="Browser", DeviceId="easysubs-lab", Version="1"'}
def call(path, body=None):
    request = urllib.request.Request(base+path, None if body is None else json.dumps(body).encode(), headers)
    with urllib.request.urlopen(request) as response:
        return json.loads(response.read() or 'null')
password = Path('.lab/password')
if not call('System/Info/Public')['StartupWizardCompleted']:
    password.touch(mode=0o600)
    password.write_text(secrets.token_urlsafe(18))
    call('Startup/Configuration', dict(ServerName='EasySubs Lab', UICulture='en-US', MetadataCountryCode='US', PreferredMetadataLanguage='en'))
    call('Startup/User')
    call('Startup/User', dict(Name='lab', Password=password.read_text()))
    call('Startup/RemoteAccess', dict(EnableRemoteAccess=True, EnableAutomaticPortMapping=False))
    call('Startup/Complete', {})
login = call('Users/AuthenticateByName', dict(Username='lab',Pw=password.read_text()))
headers['Authorization'] += ', Token="'+login['AccessToken']+'"'
if not call('Library/VirtualFolders'):
    call('Library/VirtualFolders?name=Lessons&collectionType=homevideos&paths=%2Fmedia&refreshLibrary=true', {'LibraryOptions':{'EnableRealtimeMonitor':False}})
call('Library/Refresh', {})
