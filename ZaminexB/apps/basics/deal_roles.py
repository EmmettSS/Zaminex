"""Role labels and capabilities come exclusively from the published snapshot."""
from .deal_behaviors import policy_for_version


def version_role_policy(version):
    policy = policy_for_version(version)
    roles = policy['roles']
    fixed = [r['code'] for r in roles if r.get('locked')]
    return {
        'required_roles': [r['code'] for r in roles if r['minimum'] > 0],
        'party_roles': {r['code']: r['label'] for r in roles},
        'role_definitions': roles,
        'fixed_roles': fixed,
        'editable_roles': [r['code'] for r in roles if r['code'] not in fixed],
        'signature_roles': [r['code'] for r in roles if r['signature']],
        'default_add_role': next((r['code'] for r in roles if r['source'] == 'inquiry'), next((r['code'] for r in roles if not r.get('locked')), roles[0]['code'])),
        'default_owner_role': next((r['code'] for r in roles if r['source'] == 'owners'), None),
        'ownership_enabled': policy['ownership']['enabled'],
    }
