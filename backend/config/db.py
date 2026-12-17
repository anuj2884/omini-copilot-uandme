# Simple in-memory mock database for demo mode
class MockCollection:
    def __init__(self):
        self.data = []
    
    def find(self, query={}, projection=None):
        return self.data
    
    def insert_one(self, doc):
        self.data.append(doc)
        return type('Result', (), {'inserted_id': len(self.data)})()
    
    def delete_many(self, query={}):
        self.data = []
        return type('Result', (), {'deleted_count': len(self.data)})()


# Use mock database - MongoDB optional
chat_collection = MockCollection()
print("Using in-memory mock database")
