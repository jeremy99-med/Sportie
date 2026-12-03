from django.db import migrations

ADD_COLUMNS = """
ALTER TABLE video_upload ADD COLUMN player_point TEXT;
ALTER TABLE video_upload ADD COLUMN heatmap_path TEXT NOT NULL DEFAULT '';
"""

DROP_COLUMNS = """
ALTER TABLE video_upload DROP COLUMN player_point;
ALTER TABLE video_upload DROP COLUMN heatmap_path;
"""


class Migration(migrations.Migration):
    dependencies = [("video_analyzer", "0001_video_upload_and_report")]
    operations = [migrations.RunSQL(ADD_COLUMNS, reverse_sql=DROP_COLUMNS)]
