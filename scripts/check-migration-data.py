"""Hash the original columns, without printing member data or password hashes."""
import argparse
import hashlib
import json
import os
from pathlib import Path
import subprocess

parser = argparse.ArgumentParser()
parser.add_argument('mode', choices=['snapshot', 'verify'])
args = parser.parse_args()
if not os.environ.get('MYSQL_PWD'):
    raise SystemExit('Set MYSQL_PWD locally before running')
columns = {
    'user': 'id,username,password,gender,age,height,weight,goal,status,create_time',
    'action': 'id,name,target_muscle,equipment,difficulty,description',
    'plan': 'id,user_id,plan_name,create_time',
    'plan_detail': 'id,plan_id,action_id,sets,reps,sort_order',
    'record': 'id,user_id,action_id,weight,reps,sets,train_date',
}
snapshot = {}
for table, fields in columns.items():
    data = subprocess.check_output(['mysql', '-u', 'root', '-h', '127.0.0.1', '-N',
        '--default-character-set=utf8mb4', 'fitness_db', '-e', f'SELECT {fields} FROM `{table}` ORDER BY id'])
    snapshot[table] = {'rows': len(data.splitlines()), 'sha256': hashlib.sha256(data).hexdigest()}
path = Path('.backups/stage2-original-data.json')
if args.mode == 'snapshot':
    path.parent.mkdir(exist_ok=True)
    with path.open('x', encoding='utf8') as target:
        json.dump(snapshot, target, indent=2)
else:
    expected = json.loads(path.read_text(encoding='utf8'))
    if expected != snapshot:
        raise SystemExit('Original data changed: stop and inspect before accepting migration')
    print('PASS: all original column values and row counts match the pre-migration snapshot')
print({table: value['rows'] for table, value in snapshot.items()})
