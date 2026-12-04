#!/usr/bin/env python3
"""Structural smoke tests for JDCM_REFERENCE_SCHEMA.sql; Python stdlib only.
Synthetic IDs/hashes are intentional. No application/domain or security tests.
Run: python validate_reference_schema.py (does not touch a user's database).
"""
import sqlite3
import tempfile
from pathlib import Path

SCHEMA = Path(__file__).with_name('JDCM_REFERENCE_SCHEMA.sql')
PASSED = []

def check(name, condition):
    if not condition:
        raise AssertionError(name)
    PASSED.append(name)
    print('PASS:', name)

def rejects(db, name, sql, args=()):
    db.execute('SAVEPOINT negative_test')
    try:
        try:
            db.execute(sql, args)
            # Some FKs are deferred; a nested savepoint is not a commit.
            if db.execute('PRAGMA foreign_key_check').fetchall():
                rejected = True
            else:
                rejected = False
        except sqlite3.IntegrityError:
            rejected = True
    finally:
        db.execute('ROLLBACK TO negative_test')
        db.execute('RELEASE negative_test')
    check(name, rejected)

def rev(db, rid, record, sequence):
    db.execute('INSERT INTO revisions VALUES (?,?,?,?,?,?,?,?,?,?)',
               (rid, record, 1, 1, 'a'*64, 'b'*64, 'test-installation',
                '2026-12-04T12:00:00Z', sequence, '{}'))

def run():
    with tempfile.TemporaryDirectory(prefix='jdcm-schema-') as directory:
        path = Path(directory) / 'test.sqlite'
        db = sqlite3.connect(path)
        try:
            db.executescript(SCHEMA.read_text(encoding='utf-8'))
            check('schema loads; foreign keys enabled', db.execute('PRAGMA foreign_keys').fetchone() == (1,))
            check('26 reference tables', db.execute("SELECT count(*) FROM sqlite_master WHERE type='table'").fetchone() == (26,))
            db.execute("INSERT INTO scopes VALUES ('catalog','catalog',NULL)")
            db.execute("INSERT INTO records VALUES ('library','library','catalog','2026-12-04')")
            db.execute("INSERT INTO scopes VALUES ('library-scope','library','library')")
            for rid in ('creature-a', 'creature-b', 'note-a'):
                db.execute('INSERT INTO records VALUES (?,?,?,?)',
                           (rid, 'campaign_note' if rid=='note-a' else 'creature', 'library-scope', '2026-12-04'))
            for rid, record, seq in [('lib1','library',1),('a1','creature-a',1),('a2','creature-a',2),('b1','creature-b',1),('n1','note-a',1)]:
                rev(db, rid, record, seq)
            db.execute("INSERT INTO revision_parents VALUES ('creature-a','a2','a1')")
            db.executemany('INSERT INTO record_heads VALUES (?,?)', [('library','lib1'),('creature-a','a2'),('creature-b','b1'),('note-a','n1')])
            db.execute("INSERT INTO revision_links VALUES ('n1','live-link','creature-a',NULL,'live','references','dm_only',1)")
            db.execute("INSERT INTO revision_links VALUES ('n1','pin-link','creature-a','a1','pinned','references','dm_only',1)")
            db.commit()
            check('valid fixture has no FK violations', not db.execute('PRAGMA foreign_key_check').fetchall())
            check('live head and historical pin coexist', db.execute("SELECT revision_id FROM active_records WHERE record_id='creature-a'").fetchone()==('a2',) and db.execute("SELECT target_revision_id FROM active_links WHERE link_id='pin-link'").fetchone()==('a1',))
            rejects(db,'wrong-record active head rejected',"UPDATE record_heads SET revision_id='b1' WHERE record_id='creature-a'")
            rejects(db,'wrong-record pinned link rejected',"INSERT INTO revision_links VALUES ('n1','bad','creature-a','b1','pinned','references','dm_only',1)")
            rejects(db,'missing target rejected',"INSERT INTO revision_links VALUES ('n1','bad','missing',NULL,'live','references','dm_only',1)")
            rejects(db,'cross-record parent rejected',"INSERT INTO revision_parents VALUES ('creature-a','a2','b1')")
            rejects(db,'self-parent rejected',"INSERT INTO revision_parents VALUES ('creature-a','a2','a2')")
            rejects(db,'revision update blocked',"UPDATE revisions SET sequence_hint=9 WHERE revision_id='a1'")
            rejects(db,'revision delete blocked',"DELETE FROM revisions WHERE revision_id='a1'")
            rejects(db,'invalid link mode rejected',"INSERT INTO revision_links VALUES ('n1','bad','creature-a',NULL,'pinned','references','dm_only',1)")
            rejects(db,'invalid JSON rejected',"INSERT INTO settings VALUES ('bad','{','local')")
            rejects(db,'second catalog rejected',"INSERT INTO scopes VALUES ('other','catalog',NULL)")
            blob='c'*64
            db.execute('INSERT INTO asset_blobs VALUES (?,?,?,?,?)',(blob,123,'image/png',10,10))
            db.executemany('INSERT INTO assets VALUES (?,?,?,?,?,?)', [('art-a',blob,'art.png','{}',None,'2026-12-04'),('art-b',blob,'copy.png','{}',None,'2026-12-04')])
            db.execute("INSERT INTO revision_assets VALUES ('a1','image1','art-a','portrait','dm_only')")
            db.commit()
            check('distinct logical assets share blob identity', db.execute('SELECT count(*) FROM assets').fetchone()==(2,) and db.execute('SELECT count(*) FROM asset_blobs').fetchone()==(1,))
            db.execute('BEGIN')
            db.execute("UPDATE record_heads SET revision_id='a1' WHERE record_id='creature-a'")
            db.rollback()
            check('transaction rollback preserves head',db.execute("SELECT revision_id FROM record_heads WHERE record_id='creature-a'").fetchone()==('a2',))
            with sqlite3.connect(Path(directory)/'snapshot.sqlite') as dest:
                db.backup(dest)
                dest.execute('PRAGMA foreign_keys=ON')
                check('SQLite snapshot integrity and heads',dest.execute('PRAGMA integrity_check').fetchone()==('ok',) and not dest.execute('PRAGMA foreign_key_check').fetchall() and dest.execute('SELECT count(*) FROM record_heads').fetchone()==(4,))
            check('final original DB integrity',db.execute('PRAGMA integrity_check').fetchone()==('ok',) and not db.execute('PRAGMA foreign_key_check').fetchall())
        finally:
            db.close()
        with sqlite3.connect(path) as reopened:
            check('on-disk reopen retains active head',reopened.execute("SELECT revision_id FROM record_heads WHERE record_id='creature-a'").fetchone()==('a2',))
    print(f'\n{len(PASSED)} structural checks passed using SQLite {sqlite3.sqlite_version}.')
    print('Not tested: production code, merge algorithm, canonical hashes, domain validation, blob files, archive recovery, Foundry, Electron or installers.')

if __name__ == '__main__':
    run()
