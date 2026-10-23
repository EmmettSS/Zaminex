import os
from datetime import timedelta
from decimal import Decimal

from django.contrib.auth.models import Group, Permission
from django.contrib.contenttypes.models import ContentType
from django.core.management.base import BaseCommand, CommandError
from django.db import transaction
from django.utils import timezone

from apps.accounts.models import SalesRange, ScopeMembership, StaffProfile, User
from apps.basics.models import City, DealType, DealTypeVersion, District, PropertyType, PropertyUsage, Province
from apps.basics.terms import default_terms_schema
from apps.crm import models
from apps.followups.models import FollowUp
from apps.listings.models import PropertyFile
from apps.notifications.models import Notification
from apps.properties.models import Property
from apps.tasks.models import Task


class Command(BaseCommand):
    help = "ثبت داده نمایشی CRM با شناسه‌های ثابت و بدون حذف داده موجود"

    def add_arguments(self, parser):
        parser.add_argument("--password", default=os.environ.get("CRM_DEMO_PASSWORD", ""))

    @transaction.atomic
    def handle(self, *args, **options):
        if not options["password"]:
            raise CommandError("رمز حساب‌های نمایشی را با CRM_DEMO_PASSWORD یا گزینه password تعیین کنید.")
        now = timezone.now().replace(second=0, microsecond=0)
        ranges = [SalesRange.objects.get_or_create(name=name)[0] for name in ["شمال تهران", "غرب تهران", "مرکز"]]
        staff_data = [
            ("demo.general", "GENERAL_MANAGER", "مدیر کل نمونه", None),
            ("demo.north", "RANGE_MANAGER", "مدیر شمال نمونه", 0),
            ("demo.west", "RANGE_MANAGER", "مدیر غرب نمونه", 1),
            ("demo.agent1", "AGENT", "مشاور اول نمونه", 0),
            ("demo.agent2", "AGENT", "مشاور دوم نمونه", 1),
            ("demo.agent3", "AGENT", "مشاور سوم نمونه", 2),
            ("demo.contract", "CONTRACT_OFFICER", "مسئول قرارداد نمونه", None),
            ("demo.finance", "FINANCE", "مسئول مالی نمونه", None),
        ]
        users = []
        new_groups = set()
        for index, (username, group_name, full_name, scope_index) in enumerate(staff_data):
            user, created = User.objects.get_or_create(username=username)
            if created:
                user.set_password(options["password"])
                user.first_name = full_name
                user.save(update_fields=["password", "first_name"])
            group, group_created = Group.objects.get_or_create(name=group_name)
            if group_created:
                new_groups.add(group_name)
            if created:
                user.groups.set([group])
            StaffProfile.objects.get_or_create(user=user, defaults={"full_name": full_name, "mobile": f"099900000{index:02d}", "staff_code": f"DEMO-{index + 1:03d}", "branch": "دفتر نمایشی"})
            if scope_index is not None:
                sales_range = ranges[scope_index]
                membership_role = "MANAGER" if group_name == "RANGE_MANAGER" else "MEMBER"
                ScopeMembership.objects.get_or_create(sales_range=sales_range, user=user, membership_role=membership_role, ended_at=None, defaults={"started_at": now})
                (sales_range.managers if membership_role == "MANAGER" else sales_range.members).add(user)
            users.append(user)
        contract_group = Group.objects.get(name="CONTRACT_OFFICER")
        if "CONTRACT_OFFICER" in new_groups:
            contract_group.permissions.set(Permission.objects.filter(content_type=ContentType.objects.get_for_model(User), codename__in=["deal.view", "contract.view", "profile.edit"]))
        contacts = []
        names = ["آرمان پارسا", "بهار مهران", "کیان راد", "نیلوفر شایان", "سامان نیکو", "رها فرهمند", "پویا روشن", "مینا فرزان", "سپهر آرا", "نگار دادگر"]
        for index, name in enumerate(names):
            contact, _ = models.Contact.objects.get_or_create(national_code=f"9999900{index:03d}", defaults={"full_name": f"{name} ـ نمونه", "created_by": users[1], "notes": "داده نمایشی و غیرواقعی"})
            models.ContactPhone.objects.get_or_create(contact=contact, normalized_phone=f"099911100{index:02d}", defaults={"phone": f"099911100{index:02d}", "is_primary": True})
            contacts.append(contact)
        province, _ = Province.objects.get_or_create(name="demo-tehran", defaults={"display_name": "تهران نمایشی"})
        city, _ = City.objects.get_or_create(name="demo-tehran-city", province=province, defaults={"display_name": "تهران نمایشی"})
        district, _ = District.objects.get_or_create(name="demo-center", city=city, defaults={"display_name": "محله نمایشی"})
        usage, _ = PropertyUsage.objects.get_or_create(name="demo-residential", defaults={"display_name": "مسکونی"})
        property_type, _ = PropertyType.objects.get_or_create(name="demo-apartment", property_usage=usage, defaults={"display_name": "آپارتمان"})
        types = []
        type_data = [("sale", "فروش", "SALE"), ("rent", "رهن و اجاره", "RENT"), ("full_mortgage", "رهن کامل", "FULL_MORTGAGE"), ("pre_sale", "پیش‌فروش", "PRE_SALE"), ("partnership", "مشارکت در ساخت", "PARTNERSHIP"), ("exchange", "معاوضه", "EXCHANGE")]
        for index, (code, label, family) in enumerate(type_data):
            deal_type, _ = DealType.objects.get_or_create(name=code, defaults={"display_name": label, "family": family, "sort_order": index})
            version, _ = DealTypeVersion.objects.get_or_create(deal_type=deal_type, version_number=1, defaults={"family": family, "terms_schema": default_terms_schema(family), "financial_fields": [field["key"] for field in default_terms_schema(family)["fields"]], "required_roles": ["BUYER", "SELLER"] if family not in {"RENT", "FULL_MORTGAGE"} else ["TENANT", "LANDLORD"], "status": "PUBLISHED", "published_at": now, "created_by": users[0]})
            types.append((deal_type, version))
        properties = []
        for index in range(10):
            agent = users[3 + index % 3]
            prop, _ = Property.objects.get_or_create(title=f"ملک نمایشی {index + 1}", consultant=agent, defaults={"internal_code": "", "property_type": "APARTMENT", "property_type_ref": property_type, "property_usage": usage, "deal_type": "SALE", "area": 80 + index * 5, "address": "نشانی نمایشی؛ فاقد موقعیت واقعی", "district": district, "review_status": "APPROVED" if index < 6 else "NOT_SUBMITTED"})
            models.PropertyParty.objects.get_or_create(property=prop, contact=contacts[index], role="OWNER", defaults={"is_primary": True, "share_percent": Decimal("100")})
            properties.append(prop)
        cases = []
        for index in range(12):
            agent = users[3 + index % 3]
            case, _ = models.PropertyRegistrationRequest.objects.get_or_create(code=f"DEMO-CASE-{index + 1:03d}", defaults={"contact": contacts[index % 10], "created_by": users[1], "sales_range": ranges[index % 3], "lead_status": "PENDING" if index == 0 else "ACCEPTED", "acceptance_status": "UNASSIGNED" if index < 2 else "PENDING" if index == 2 else "ACCEPTED", "assigned_to": agent if index > 1 else None, "assigned_at": now if index > 1 else None, "accepted_at": now if index > 2 else None, "due_at": now + timedelta(days=index % 4 + 1), "resulting_property": properties[index] if index < 10 else None, "status": "CLOSED" if index == 10 else "DUPLICATE" if index == 11 else "COMPLETED" if index < 6 and index > 2 else "ACTIVE", "description": "پرونده نمایشی"})
            if index == 11 and case.duplicate_of_id is None:
                case.duplicate_of = cases[0]
                case.save(update_fields=["duplicate_of"])
            if 3 <= index < 10:
                appraisal, _ = models.PropertyAppraisal.objects.get_or_create(registration_request=case, defaults={"property": properties[index], "report_text": "گزارش کارشناسی نمایشی", "is_complete": True, "findings": {"visit": "ثبت بازدید نمونه"}, "updated_by": agent})
                decision = "CHANGES_REQUIRED" if index == 6 else "PENDING" if index == 7 else "APPROVED"
                models.PropertyReview.objects.get_or_create(property=properties[index], registration_request=case, version=1, defaults={"decision": decision, "snapshot": {"title": properties[index].title}, "appraisal_snapshot": {"report_text": appraisal.report_text}, "submitted_by": agent, "reviewed_by": users[1] if decision != "PENDING" else None, "reason": "نیاز به تکمیل نشانی" if decision == "CHANGES_REQUIRED" else ""})
            cases.append(case)
        listings = []
        financial_terms = [{"sale_price": 6000000000}, {"deposit": 500000000, "monthly_rent": 15000000}, {"deposit": 1200000000}, {"down_payment": 2000000000, "installments": "چهار قسط نمایشی"}, {"owner_share": 50, "contribution": "آورده ساخت نمونه"}, {"exchange_asset": "آپارتمان نمونه", "cash_difference": 300000000}]
        for index, (deal_type, version) in enumerate(types):
            terms = financial_terms[index]
            listing, _ = PropertyFile.objects.get_or_create(property=properties[index], deal_type=deal_type, defaults={"title": f"عرضه نمایشی {deal_type.display_name}", "created_by": users[0], "assigned_to": properties[index].consultant, "deal_type_version": version, "publish_channel": "WEBSITE", "sale_price": terms.get("sale_price"), "deposit": terms.get("deposit"), "monthly_rent": terms.get("monthly_rent"), "price_details": terms, "status": "ACTIVE"})
            listings.append(listing)
        inquiries = []
        for index in range(6):
            inquiry, _ = models.Inquiry.objects.get_or_create(code=f"DEMO-INQ-{index + 1:03d}", defaults={"contact": contacts[4 + index], "created_by": users[1], "sales_range": ranges[index % 3], "lead_status": "ACCEPTED", "assigned_to": users[3 + index % 3], "acceptance_status": "ACCEPTED", "assigned_at": now, "accepted_at": now, "due_at": now + timedelta(days=2), "description": "نیاز نمایشی مشتری"})
            preference, _ = models.InquiryPreference.objects.get_or_create(inquiry=inquiry, deal_type=types[index][0], defaults={"deal_type_version": types[index][1], "max_amount": 9000000000, "min_area": 60, "max_area": 200})
            preference.districts.add(district)
            inquiries.append(inquiry)
        intro, _ = models.Introduction.objects.get_or_create(inquiry=inquiries[0], property_file=listings[0], defaults={"introduced_by": users[3], "buyer_consultant": users[3], "seller_consultant": properties[0].consultant, "introduced_terms_snapshot": financial_terms[0]})
        task, _ = Task.objects.get_or_create(title="بازدید نمایشی ملک اول", created_by=users[0], defaults={"assigned_to": users[3], "property": properties[0], "inquiry": inquiries[0], "due_date": (now - timedelta(days=1)).date(), "task_type": "VIEWING", "status": "COMPLETED", "completed_at": now})
        viewing, _ = models.Viewing.objects.get_or_create(introduction=intro, task=task, defaults={"scheduled_at": now - timedelta(days=1), "assigned_to": users[3], "result": "INTERESTED", "completed_at": now})
        deal, _ = models.Deal.objects.get_or_create(introduction=intro, viewing=viewing, defaults={"property_file": listings[0], "inquiry": inquiries[0], "assigned_to": users[3], "deal_type_version": types[0][1], "stage": "FINALIZED", "result_notes": "توافق نمونه", "closed_at": now})
        contract, _ = models.Contract.objects.get_or_create(deal=deal, defaults={"contract_number": "DEMO-CONTRACT-001", "deal_type_version": types[0][1], "terms_snapshot": financial_terms[0], "sale_price": 6000000000, "created_by": users[0], "status": "FINALIZED", "signed_at": now, "effective_at": now, "finalized_at": now, "finalized_by": users[0]})
        for contact, role in [(contacts[0], "SELLER"), (contacts[4], "BUYER")]:
            models.DealParticipant.objects.get_or_create(deal=deal, contact=contact, participant_role=role, defaults={"is_primary": True})
            party, _ = models.ContractParty.objects.get_or_create(contract=contract, contact=contact, party_role=role, defaults={"identity_snapshot": {"full_name": contact.full_name, "national_code": contact.national_code}})
            models.ContractSignature.objects.get_or_create(contract_party=party, defaults={"status": "SIGNED", "signed_at": now, "recorded_by": users[6]})
        if listings[0].status == "ACTIVE" and contract.status == "FINALIZED":
            listings[0].status = "SOLD"
            listings[0].save(update_fields=["status"])
            properties[0].status = "SOLD"
            properties[0].save(update_fields=["status"])
            inquiries[0].status = "COMPLETED"
            inquiries[0].save(update_fields=["status"])
        policy, _ = models.CommissionPolicyVersion.objects.get_or_create(deal_type=types[0][0], version_number=1, defaults={"name": "سیاست صرفاً نمایشی", "calculation_method": "FLAT", "parameters": {"flat_amount": 10000000}, "status": "PUBLISHED", "created_by": users[0]})
        commission, _ = models.Commission.objects.get_or_create(contract=contract, debtor_contact=contacts[4], defaults={"policy_version": policy, "calculation_snapshot": {"demo": True, "amount": 10000000}, "calculated_amount": 10000000, "final_amount": 10000000, "status": "PARTIALLY_PAID"})
        models.CommissionShare.objects.get_or_create(commission=commission, beneficiary_user=users[3], defaults={"share_percent": 40, "amount": 4000000})
        payment, _ = models.Payment.objects.get_or_create(reference_number="DEMO-PAY-001", defaults={"direction": "IN", "contact": contacts[4], "amount": 3000000, "paid_at": now, "recorded_by": users[7], "method": "واریز نمایشی"})
        models.PaymentAllocation.objects.get_or_create(payment=payment, commission=commission, defaults={"amount": 3000000})
        FollowUp.objects.get_or_create(title="پیگیری نمایشی متقاضی", consultant=users[3], defaults={"contact_name": contacts[4].full_name, "scheduled_at": now + timedelta(days=1), "inquiry": inquiries[0]})
        Notification.objects.get_or_create(event_key="demo:welcome:general", defaults={"user": users[0], "type": "task_assigned", "title": "پرونده‌های نمایشی آماده‌اند", "message": "داده‌های این فضای نمایش واقعی نیستند.", "metadata": {"url": "/app/crm/"}})
        self.stdout.write(self.style.SUCCESS("داده نمایشی ثبت شد؛ رمزها نمایش داده نمی‌شوند."))
