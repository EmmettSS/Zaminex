from django.db import migrations, models


class Migration(migrations.Migration):
    dependencies = [("crm", "0037_assignmenthistory_responsibility_and_more")]

    operations = [
        migrations.AddField(
            model_name="workflowsettings",
            name="prevent_duplicate_contact_mobile",
            field=models.BooleanField(default=True, verbose_name="جلوگیری از ثبت موبایل تکراری اشخاص"),
        ),
    ]
