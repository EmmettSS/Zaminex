"""Explicit one-owner/one-buyer sale fixture, never a production default."""
from apps.crm import models
from apps.basics.deal_behaviors import policy_for_version
from apps.crm.services.ownership_transfer import save_transfer_plan


def prepare_test_sale_transfer(contract, manager):
    if not policy_for_version(contract.deal_type_version)["ownership"]["enabled"]:
        return contract
    owners = list(models.PropertyParty.objects.filter(property=contract.deal.property_file.property, role="OWNER", ended_at__isnull=True))
    buyers = list(contract.parties.filter(party_role="BUYER"))
    sellers = list(contract.parties.filter(party_role="SELLER"))
    assert len(owners) == len(buyers) == len(sellers) == 1, "This fixture requires explicit single owner and buyer; multi-party tests must specify allocations."
    owners[0].share_percent = 100
    owners[0].save(update_fields=["share_percent"])
    contract.refresh_from_db()
    return save_transfer_plan(contract.pk, manager, {"version": contract.version, "transfers": [{"from_party": sellers[0].pk, "to_party": buyers[0].pk, "share_percent": "100"}]})
