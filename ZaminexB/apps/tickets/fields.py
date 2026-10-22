import json

from django.contrib.postgres.fields import ArrayField


class PortableArrayField(ArrayField):
    """Use PostgreSQL arrays on PostgreSQL and JSON text on SQLite."""

    def db_type(self, connection):
        if connection.vendor == "sqlite":
            return "text"
        return super().db_type(connection)

    def get_placeholder(self, value, compiler, connection):
        if connection.vendor == "sqlite":
            return "%s"
        return super().get_placeholder(value, compiler, connection)

    def get_db_prep_value(self, value, connection, prepared=False):
        if connection.vendor != "sqlite":
            return super().get_db_prep_value(value, connection, prepared=prepared)

        if value is None or hasattr(value, "as_sql"):
            return value
        if isinstance(value, str):
            value = json.loads(value)
        if not isinstance(value, (list, tuple)):
            raise TypeError("SQLite array values must be a list or tuple.")

        prepared_values = [
            self.base_field.get_db_prep_value(item, connection, prepared=False)
            for item in value
        ]
        return json.dumps(prepared_values, ensure_ascii=False)

    def from_db_value(self, value, expression, connection):
        if value is None:
            return None
        if connection.vendor != "sqlite":
            if hasattr(self.base_field, "from_db_value"):
                return self._from_db_value(value, expression, connection)
            return value

        values = json.loads(value) if isinstance(value, str) else value
        if not isinstance(values, (list, tuple)):
            raise ValueError("Stored SQLite array value is not a JSON list.")
        return [self.base_field.to_python(item) for item in values]
