from datetime import timedelta
from django.test import Client
from django.utils import timezone
from django.core.exceptions import PermissionDenied, ValidationError
from apps.accounts.models import StaffProfile
from apps.crm import models
from apps.crm.services.inquiry_shares import create_share, link_path, revoke_shares
from .test_inquiry_workflow import InquiryFlowBase


class InquiryShareTests(InquiryFlowBase):
    def setUp(self):
        super().setUp()
        self.inquiry = self.accepted_share_inquiry()
        self.intro = self.introduced(self.inquiry)
        StaffProfile.objects.update_or_create(user=self.agent2, defaults={'full_name': 'مشاور آزمایشی', 'mobile': '09121234567'})
        self.public = Client()

    def accepted_share_inquiry(self, *, deal_type=None, deal_type_version=None):
        # Current registration uses a saved need/range, not the removed global assignment API.
        inquiry = models.Inquiry.objects.create(contact=self.buyer, created_by=self.agent2,
            lead_status='ACCEPTED', acceptance_status='ACCEPTED', needs_confirmed_at=timezone.now())
        models.InquiryPreference.objects.create(inquiry=inquiry, deal_type=deal_type or self.deal_type,
            deal_type_version=deal_type_version or self.sale_version, max_amount=1500000, min_area=80)
        self.route_inquiry(inquiry, self.agent2)
        self.auth(self.agent2)
        return inquiry

    def test_share_permission_can_be_revoked_without_disabling_introductions(self):
        from django.contrib.auth.models import Group, Permission
        group = Group.objects.get(name='AGENT')
        permission = Permission.objects.get(content_type__app_label='accounts', codename='inquiry.share')
        self.auth(self.agent2)
        url = f'/crm/api/inquiries/{self.inquiry.pk}/share-link/'
        group.permissions.remove(permission)
        for method in (self.client.get, self.client.post, self.client.delete):
            self.assertEqual(method(url).status_code, 403)
        from apps.accounts.permissions import has_permission
        self.assertTrue(has_permission(self.agent2, 'introduction.manage'))
        group.permissions.add(permission)
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        self.assertEqual(self.client.delete(url).status_code, 200)

    def test_custom_internal_manager_role_can_receive_share_permission(self):
        from django.contrib.auth.models import Group, Permission
        from apps.accounts.models import Role, RolePermission
        role = Role.objects.create(code='INTERNAL_SHARE_TEST', name='مدیر داخلی آزمایشی', permissions_provisioned=True)
        role.permissions.set(RolePermission.objects.filter(code__in=['inquiry.view', 'inquiry.manage', 'inquiry.share']))
        self.agent2.groups.clear()
        self.agent2.groups.add(Group.objects.get(name=role.code))
        self.auth(self.agent2)
        url = f'/crm/api/inquiries/{self.inquiry.pk}/share-link/'
        response = self.client.post(url, {}, format='json')
        self.assertEqual(response.status_code, 200, response.content)
        role.permissions.remove(RolePermission.objects.get(code='inquiry.share'))
        self.assertEqual(self.client.get(url).status_code, 403)

    def test_general_and_range_managers_can_share_in_scope(self):
        for user in (self.gm, self.manager):
            self.auth(user)
            response = self.client.post(f'/crm/api/inquiries/{self.inquiry.pk}/share-link/', {}, format='json')
            self.assertEqual(response.status_code, 200, response.content)

    def test_public_link_has_advisor_and_only_safe_request_data(self):
        link = create_share(self.inquiry.pk, self.agent2, 'test-create')
        path = link_path(link)
        response = self.public.get(path + 'data/')
        self.assertEqual(response.status_code, 200, response.content)
        data = response.json()
        self.assertEqual(data['advisor']['name'], 'مشاور آزمایشی')
        self.assertEqual(data['advisor']['phone'], '09121234567')
        self.assertEqual([row['property_file_id'] for row in data['results']], [self.listing.pk])
        self.assertNotIn('address', data['results'][0])
        self.assertNotIn('description', data['results'][0])
        self.assertNotIn('owner', data['results'][0])
        self.assertIn('no-store', response['Cache-Control'])
        self.assertEqual(response['Referrer-Policy'], 'no-referrer')
        self.assertEqual(self.public.get('/property-files/explore/').status_code, 404)
        self.assertEqual(self.public.get('/crm/api/inquiries/').status_code, 404)
        self.assertEqual(self.public.get(path + 'image/999999/').status_code, 404)

    def test_expiration_revocation_and_regeneration(self):
        first = create_share(self.inquiry.pk, self.agent2, 'first')
        second = create_share(self.inquiry.pk, self.agent2, 'second')
        self.assertEqual(self.public.get(link_path(first)).status_code, 404)
        self.assertEqual(self.public.get(link_path(second)).status_code, 200)
        self.assertEqual(create_share(self.inquiry.pk, self.agent2, 'second').pk, second.pk)
        self.assertEqual(models.InquiryShareLink.objects.filter(inquiry=self.inquiry).count(), 2)
        second.expires_at = timezone.now() - timedelta(seconds=1)
        second.save(update_fields=['expires_at'])
        self.assertEqual(self.public.get(link_path(second) + 'data/').status_code, 404)
        third = create_share(self.inquiry.pk, self.agent2, 'third')
        revoke_shares(self.inquiry.pk, self.agent2)
        self.assertEqual(self.public.get(link_path(third)).status_code, 404)

    def test_permissions_closed_introduction_and_invalid_token(self):
        with self.assertRaises(PermissionDenied):
            create_share(self.inquiry.pk, self.agent, 'other')
        link = create_share(self.inquiry.pk, self.agent2, 'allowed')
        self.intro.status = models.Introduction.Status.CLOSED
        self.intro.save(update_fields=['status'])
        self.assertEqual(self.public.get(link_path(link) + 'data/').status_code, 404)
        with self.assertRaises(ValidationError):
            create_share(self.inquiry.pk, self.agent2, 'empty')
        self.assertEqual(self.public.get('/offers/invalid/data/').status_code, 404)

    def test_link_management_endpoint_scoped_and_idempotent(self):
        self.auth(self.agent2)
        url = f'/crm/api/inquiries/{self.inquiry.pk}/share-link/'
        response = self.client.post(url, {}, format='json', HTTP_IDEMPOTENCY_KEY='same-request')
        self.assertEqual(response.status_code, 200, response.content)
        again = self.client.post(url, {}, format='json', HTTP_IDEMPOTENCY_KEY='same-request')
        self.assertEqual(response.data['url'], again.data['url'])
        self.assertEqual(self.client.delete(url).status_code, 200)
        self.assertIsNone(self.client.get(url).data['url'])

    def test_advisor_phone_is_required_before_sharing(self):
        StaffProfile.objects.filter(user=self.agent2).update(mobile=None)
        with self.assertRaises(ValidationError):
            create_share(self.inquiry.pk, self.agent2, 'no-phone')

    def test_images_are_scoped_and_cannot_survive_revocation(self):
        import tempfile
        from django.test import override_settings
        from django.core.files.uploadedfile import SimpleUploadedFile
        from apps.properties.models import PropertyImage, Property
        with tempfile.TemporaryDirectory() as directory, override_settings(MEDIA_ROOT=directory):
            own = PropertyImage.objects.create(property=self.property, image=SimpleUploadedFile('shared-test.gif', b'GIF89a', content_type='image/gif'))
            other_property = Property.objects.create(title='ملک آزمایشی غیرمرتبط', internal_code='P-SHARE-OTHER', consultant=self.agent2, area=70, district=self.district)
            other = PropertyImage.objects.create(property=other_property, image=SimpleUploadedFile('private-test.gif', b'GIF89a', content_type='image/gif'))
            profile = StaffProfile.objects.get(user=self.agent2)
            profile.profile_image = SimpleUploadedFile('advisor-test.gif', b'GIF89a', content_type='image/gif')
            profile.save(update_fields=['profile_image'])
            link = create_share(self.inquiry.pk, self.agent2, 'images')
            path = link_path(link)
            response = self.public.get(path + f'image/{own.pk}/')
            self.assertEqual(response.status_code, 200)
            self.assertEqual(b''.join(response.streaming_content), b'GIF89a')
            self.assertEqual(self.public.get(path + f'image/{other.pk}/').status_code, 404)
            response = self.public.get(path + 'advisor-photo/')
            self.assertEqual(response.status_code, 200)
            self.assertEqual(b''.join(response.streaming_content), b'GIF89a')
            revoke_shares(self.inquiry.pk, self.agent2)
            self.assertEqual(self.public.get(path + f'image/{own.pk}/').status_code, 404)
            self.assertEqual(self.public.get(path + 'advisor-photo/').status_code, 404)

    def test_new_introductions_need_a_new_link_and_unavailable_files_disappear(self):
        from apps.properties.models import Property
        from apps.listings.models import PropertyFile
        link = create_share(self.inquiry.pk, self.agent2, 'snapshot')
        second_property = Property.objects.create(title='آزمایشی دوم', internal_code='P-SHARE-SECOND', consultant=self.agent2, area=70, district=self.district, review_status='APPROVED', status='AVAILABLE')
        second_file = PropertyFile.objects.create(property=second_property, deal_type=self.deal_type, deal_type_version=self.sale_version, terms=dict(self.listing.terms), title='فایل آزمایشی دوم', created_by=self.agent2, assigned_to=self.agent2, status='DRAFT')
        self.activate_supply_fixture(second_file)
        models.Introduction.objects.create(inquiry=self.inquiry, property_file=second_file, introduced_by=self.agent2, buyer_consultant=self.agent2, seller_consultant=self.agent2)
        self.assertEqual([row['property_file_id'] for row in self.public.get(link_path(link) + 'data/').json()['results']], [self.listing.pk])
        new = create_share(self.inquiry.pk, self.agent2, 'snapshot-new')
        self.assertEqual(len(self.public.get(link_path(new) + 'data/').json()['results']), 2)
        self.listing.status = 'INACTIVE'
        self.listing.save(update_fields=['status'])
        self.assertEqual([row['property_file_id'] for row in self.public.get(link_path(new) + 'data/').json()['results']], [second_file.pk])

    def test_offer_details_and_customer_interest_are_scoped_versioned_and_persisted(self):
        self.intro.customer_interest = 'UNKNOWN'
        self.intro.save(update_fields=['customer_interest'])
        link = create_share(self.inquiry.pk, self.agent2, 'customer-feedback')
        path = link_path(link)
        data = self.public.get(path + 'data/').json()
        row = data['results'][0]
        self.assertIn('details', row)
        self.assertEqual(row['customer_interest'], 'UNKNOWN')
        endpoint = path + f'feedback/{self.intro.pk}/'
        response = self.public.post(endpoint, {'customer_interest': 'INTERESTED', 'version': row['version']}, content_type='application/json')
        self.assertEqual(response.status_code, 200, response.content)
        self.intro.refresh_from_db()
        self.assertEqual(self.intro.customer_interest, 'INTERESTED')
        self.assertEqual(self.public.post(endpoint, {'customer_interest': 'NOT_INTERESTED', 'version': row['version']}, content_type='application/json').status_code, 409)
        response = self.public.post(endpoint, {'customer_interest': 'NOT_INTERESTED', 'version': self.intro.version}, content_type='application/json')
        self.assertEqual(response.status_code, 200)
        self.assertEqual(self.public.get(path + 'data/').json()['results'][0]['customer_interest'], 'NOT_INTERESTED')
        self.assertEqual(self.public.post(path + 'feedback/999999/', {'customer_interest': 'INTERESTED', 'version': 1}, content_type='application/json').status_code, 404)
        self.assertEqual(self.public.post(endpoint, {'customer_interest': 'INVALID', 'version': 1}, content_type='application/json').status_code, 400)
        revoke_shares(self.inquiry.pk, self.agent2)
        self.assertEqual(self.public.post(endpoint, {'customer_interest': 'INTERESTED', 'version': 1}, content_type='application/json').status_code, 404)

    def test_public_feedback_requires_csrf(self):
        link = create_share(self.inquiry.pk, self.agent2, 'customer-csrf')
        client = Client(enforce_csrf_checks=True)
        path = link_path(link)
        payload = {'customer_interest': 'INTERESTED', 'version': self.intro.version}
        endpoint = path + f'feedback/{self.intro.pk}/'
        self.assertEqual(client.post(endpoint, payload, content_type='application/json').status_code, 403)
        data = client.get(path + 'data/').json()
        response = client.post(endpoint, payload, content_type='application/json', HTTP_X_CSRFTOKEN=data['csrf_token'])
        self.assertEqual(response.status_code, 200, response.content)

    def test_latest_rejection_can_be_restored_only_from_public_link(self):
        self.intro.status = models.Introduction.Status.CLOSED
        self.intro.customer_interest = models.Introduction.Interest.NOT_INTERESTED
        self.intro.save(update_fields=['status', 'customer_interest'])
        link = create_share(self.inquiry.pk, self.agent2, 'rejected-visible')
        path = link_path(link)
        row = self.public.get(path + 'data/').json()['results'][0]
        self.assertEqual(row['customer_interest'], 'NOT_INTERESTED')
        self.assertTrue(row['can_respond'])
        self.auth(self.agent2)
        internal = self.client.post(f'/crm/api/introductions/{self.intro.pk}/feedback/', {'customer_interest': 'INTERESTED', 'version': self.intro.version}, format='json')
        self.assertEqual(internal.status_code, 400)
        response = self.public.post(path + f'feedback/{self.intro.pk}/', {'customer_interest': 'INTERESTED', 'version': self.intro.version}, content_type='application/json')
        self.assertEqual(response.status_code, 200, response.content)
        self.intro.refresh_from_db()
        self.assertEqual(self.intro.status, 'OPEN')
        self.assertEqual(self.intro.customer_interest, 'INTERESTED')

    def test_feedback_cannot_change_an_introduction_outside_the_link_snapshot(self):
        link = create_share(self.inquiry.pk, self.agent2, 'snapshot-feedback')
        other = self.accepted_share_inquiry()
        outside = self.introduced(other)
        response = self.public.post(link_path(link) + f'feedback/{outside.pk}/', {'customer_interest': 'NOT_INTERESTED', 'version': outside.version}, content_type='application/json')
        self.assertEqual(response.status_code, 404)
        outside.refresh_from_db()
        self.assertEqual(outside.customer_interest, 'INTERESTED')

    def test_feedback_rejects_cross_origin_even_with_a_csrf_token(self):
        link = create_share(self.inquiry.pk, self.agent2, 'cross-origin')
        client = Client(enforce_csrf_checks=True)
        path = link_path(link)
        data = client.get(path + 'data/').json()
        response = client.post(path + f'feedback/{self.intro.pk}/', {'customer_interest': 'NOT_INTERESTED', 'version': self.intro.version}, content_type='application/json', HTTP_X_CSRFTOKEN=data['csrf_token'], HTTP_ORIGIN='https://untrusted.example')
        self.assertEqual(response.status_code, 403)
        self.intro.refresh_from_db()
        self.assertEqual(self.intro.customer_interest, 'INTERESTED')

    def test_video_upload_streaming_scope_ranges_and_revocation(self):
        import tempfile
        from django.test import override_settings
        from django.core.files.uploadedfile import SimpleUploadedFile
        from apps.properties.models import PropertyVideo, Property
        content = b'\x00\x00\x00\x18ftypmp42' + b'\x00' * 128
        with tempfile.TemporaryDirectory() as directory, override_settings(MEDIA_ROOT=directory):
            self.auth(self.agent2)
            endpoint = f'/properties/api/properties/{self.property.pk}/videos/'
            response = self.client.post(endpoint, {'videos': [SimpleUploadedFile('test.mp4', content, content_type='video/mp4')]}, format='multipart', HTTP_IDEMPOTENCY_KEY='video-first')
            self.assertEqual(response.status_code, 201, response.content)
            own = PropertyVideo.objects.get(property=self.property)
            self.assertEqual(self.client.get(f'/properties/api/properties/{self.property.pk}/').data['videos'][0]['id'], own.pk)
            link = create_share(self.inquiry.pk, self.agent2, 'video-link')
            path = link_path(link)
            data = self.public.get(path + 'data/').json()
            self.assertEqual(data['results'][0]['videos'][0]['url'], path + f'video/{own.pk}/')
            video_url = path + f'video/{own.pk}/'
            part = self.public.get(video_url, HTTP_RANGE='bytes=4-11')
            self.assertEqual(part.status_code, 206)
            self.assertEqual(part['Content-Type'], 'video/mp4')
            self.assertEqual(b''.join(part.streaming_content), content[4:12])
            self.assertEqual(self.public.head(video_url).status_code, 200)
            self.assertEqual(self.public.get(video_url, HTTP_RANGE='bytes=99999-').status_code, 416)
            other_property = Property.objects.create(title='ویدئوی خارج لینک', consultant=self.agent2, property_type='APARTMENT', area=1)
            other = PropertyVideo.objects.create(property=other_property, file=SimpleUploadedFile('other.mp4', content))
            self.assertEqual(self.public.get(path + f'video/{other.pk}/').status_code, 404)
            revoke_shares(self.inquiry.pk, self.agent2)
            self.assertEqual(self.public.get(video_url).status_code, 404)

    def test_video_upload_validation_limit_permissions_and_review_lock(self):
        import tempfile
        from django.test import override_settings
        from django.core.files.uploadedfile import SimpleUploadedFile
        from apps.properties.models import PropertyVideo, Property
        content = b'\x00\x00\x00\x18ftypmp42' + b'\x00' * 128
        with tempfile.TemporaryDirectory() as directory, override_settings(MEDIA_ROOT=directory):
            endpoint = f'/properties/api/properties/{self.property.pk}/videos/'
            self.auth(self.agent)
            denied = self.client.post(endpoint, {'videos': [SimpleUploadedFile('test.mp4', content)]}, format='multipart')
            self.assertIn(denied.status_code, [403, 404])
            self.auth(self.agent2)
            invalid = self.client.post(endpoint, {'videos': [SimpleUploadedFile('fake.mp4', b'<html>bad</html>')]}, format='multipart')
            self.assertEqual(invalid.status_code, 400)
            self.property.review_status = Property.ReviewStatus.PENDING
            self.property.save(update_fields=['review_status'])
            locked = self.client.post(endpoint, {'videos': [SimpleUploadedFile('test.mp4', content)]}, format='multipart')
            self.assertEqual(locked.status_code, 409)
            self.property.review_status = Property.ReviewStatus.APPROVED
            self.property.save(update_fields=['review_status'])
            for index in range(3):
                PropertyVideo.objects.create(property=self.property, file=SimpleUploadedFile(f'test{index}.mp4', content))
            limit = self.client.post(endpoint, {'videos': [SimpleUploadedFile('fourth.mp4', content)]}, format='multipart')
            self.assertEqual(limit.status_code, 400)
            video = self.property.videos.first()
            self.assertEqual(self.client.delete(endpoint + f'{video.pk}/').status_code, 204)
            self.assertEqual(self.property.videos.count(), 2)

    def test_legacy_link_without_membership_cannot_recover_unselected_rejections(self):
        link = create_share(self.inquiry.pk, self.agent2, 'legacy-rejected')
        link.introductions.remove(self.intro)
        self.intro.status = 'CLOSED'
        self.intro.customer_interest = 'NOT_INTERESTED'
        self.intro.save(update_fields=['status', 'customer_interest'])
        path = link_path(link)
        # An empty historical snapshot cannot prove which need the bearer may access.
        self.assertEqual(self.public.get(path + 'data/').status_code, 404)
        self.assertEqual(self.public.post(path + f'feedback/{self.intro.pk}/',
            {'customer_interest': 'INTERESTED', 'version': self.intro.version},
            content_type='application/json').status_code, 404)
        self.intro.refresh_from_db()
        self.assertEqual(self.intro.customer_interest, 'NOT_INTERESTED')

    def test_unavailable_rejection_disappears_from_existing_public_link(self):
        self.intro.customer_interest = 'NOT_INTERESTED'
        self.intro.save(update_fields=['customer_interest'])
        link = create_share(self.inquiry.pk, self.agent2, 'sold-hidden')
        self.listing.status = 'SOLD'
        self.listing.save(update_fields=['status'])
        path = link_path(link)
        self.assertEqual(self.public.get(path + 'data/').status_code, 404)
        response = self.public.post(path + f'feedback/{self.intro.pk}/', {'customer_interest': 'INTERESTED', 'version': self.intro.version}, content_type='application/json')
        self.assertEqual(response.status_code, 404)


    def test_reintroduction_hides_the_older_offer_and_blocks_its_feedback(self):
        self.intro.status = 'CLOSED'
        self.intro.customer_interest = 'NOT_INTERESTED'
        self.intro.save(update_fields=['status', 'customer_interest'])
        old_link = create_share(self.inquiry.pk, self.agent2, 'before-reintroduce')
        latest = models.Introduction.objects.create(inquiry=self.inquiry, property_file=self.listing, status='OPEN', customer_interest='UNKNOWN')
        old_path = link_path(old_link)
        self.assertEqual(self.public.get(old_path + 'data/').status_code, 404)
        self.assertEqual(self.public.post(old_path + f'feedback/{self.intro.pk}/', {'customer_interest': 'INTERESTED', 'version': self.intro.version}, content_type='application/json').status_code, 404)
        new_link = create_share(self.inquiry.pk, self.agent2, 'after-reintroduce')
        rows = self.public.get(link_path(new_link) + 'data/').json()['results']
        self.assertEqual([row['introduction_id'] for row in rows], [latest.pk])

    def test_own_negotiation_and_contract_are_status_tiles_and_cannot_change_interest(self):
        link = create_share(self.inquiry.pk, self.agent2, 'own-progress')
        deal = models.Deal.objects.create(inquiry=self.inquiry, introduction=self.intro, property_file=self.listing)
        path = link_path(link)
        for stage, expected in [('NEGOTIATION', 'NEGOTIATION'), ('AGREED', 'NEGOTIATION'), ('CONTRACT', 'CONTRACT'), ('FINALIZED', 'CONTRACT')]:
            deal.stage = stage
            deal.save(update_fields=['stage'])
            row = self.public.get(path + 'data/').json()['results'][0]
            self.assertEqual(row['introduction_state'], expected)
            self.assertFalse(row['can_respond'])
            self.assertEqual(self.public.post(path + f'feedback/{self.intro.pk}/', {'customer_interest': 'NOT_INTERESTED', 'version': self.intro.version}, content_type='application/json').status_code, 409)

    def test_other_inquiry_progress_is_locked_in_panel_and_hidden_in_public_and_media(self):
        from apps.crm.serializers import IntroductionSerializer
        link = create_share(self.inquiry.pk, self.agent2, 'foreign-progress')
        other = self.accepted_share_inquiry(deal_type=self.rent_type, deal_type_version=self.rent_version)
        from apps.listings.models import PropertyFile
        other_file = PropertyFile.objects.create(property=self.property, deal_type=self.rent_type, deal_type_version=self.rent_version, terms={'deposit': 1000000, 'monthly_rent': 100000}, title='فایل آزمایشی دیگر همین ملک', status='DRAFT', created_by=self.agent2)
        self.activate_supply_fixture(other_file)
        peer = models.Introduction.objects.create(inquiry=other, property_file=other_file)
        deal = models.Deal.objects.create(inquiry=other, introduction=peer, property_file=other_file)
        path = link_path(link)
        for stage in ['NEGOTIATION', 'AGREED', 'CONTRACT']:
            deal.stage = stage
            deal.save(update_fields=['stage'])
            self.assertEqual(self.public.get(path + 'data/').status_code, 404)
            serialized = IntroductionSerializer(self.intro).data
            self.assertEqual(serialized['introduction_state'], 'UNAVAILABLE')
            self.assertNotIn('introduction_state', serialized['property_file_card'])
            self.assertEqual(self.public.post(path + f'feedback/{self.intro.pk}/', {'customer_interest': 'NOT_INTERESTED', 'version': self.intro.version}, content_type='application/json').status_code, 404)
        # Result-only finalization has no contract/supply effect and releases the hold.
        deal.stage = 'FINALIZED'
        deal.save(update_fields=['stage'])
        self.assertFalse(deal.contracts.exists())
        self.assertEqual(len(self.public.get(path + 'data/').json()['results']), 1)
        self.assertEqual(IntroductionSerializer(models.Introduction.objects.get(pk=self.intro.pk)).data['introduction_state'], 'AVAILABLE')
        # A real finalization ending the supply period still revokes public access.
        contract = models.Contract.objects.create(
            deal=deal, status='FINALIZED', finalized_at=timezone.now(),
            content_history=[{'action': 'supply_period_end'}],
        )
        from apps.listings.supply import complete_property_supply
        complete_property_supply(self.property.pk, contract.finalized_at, contract=contract)
        self.assertEqual(self.public.get(path + 'data/').status_code, 404)
        self.assertEqual(IntroductionSerializer(models.Introduction.objects.get(pk=self.intro.pk)).data['introduction_state'], 'UNAVAILABLE')

    def test_foreign_progress_revokes_actual_image_and_video_access(self):
        import tempfile
        from django.test import override_settings
        from django.core.files.uploadedfile import SimpleUploadedFile
        from apps.properties.models import PropertyImage, PropertyVideo
        with tempfile.TemporaryDirectory() as directory, override_settings(MEDIA_ROOT=directory):
            image = PropertyImage.objects.create(property=self.property, image=SimpleUploadedFile('test.png', b'fixture-image'))
            video = PropertyVideo.objects.create(property=self.property, file=SimpleUploadedFile('test.mp4', b'fixture-video'))
            link = create_share(self.inquiry.pk, self.agent2, 'media-progress')
            path = link_path(link)
            for suffix in [f'image/{image.pk}/', f'video/{video.pk}/']:
                response = self.public.get(path + suffix)
                self.assertEqual(response.status_code, 200)
                b''.join(response.streaming_content)
            other = self.accepted_share_inquiry()
            peer = models.Introduction.objects.create(inquiry=other, property_file=self.listing)
            models.Deal.objects.create(inquiry=other, introduction=peer, property_file=self.listing)
            self.assertEqual(self.public.get(path + f'image/{image.pk}/').status_code, 404)
            self.assertEqual(self.public.get(path + f'video/{video.pk}/').status_code, 404)
