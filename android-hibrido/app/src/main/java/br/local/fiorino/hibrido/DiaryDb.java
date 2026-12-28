package br.local.fiorino.hibrido;

import android.content.Context;
import androidx.annotation.NonNull;
import androidx.room.*;
import org.json.*;
import java.util.*;

@Database(entities={DiaryDb.Piece.class,DiaryDb.Head.class},version=1,exportSchema=false)
public abstract class DiaryDb extends RoomDatabase {
    @Entity(primaryKeys={"name","part"})
    public static class Piece {
        @NonNull public String name="";
        public int part;
        @NonNull public String body="";
    }
    @Entity public static class Head {
        @PrimaryKey public int id=1;
        public long revision;
        public String name;
        public int count;
    }
    @Dao public interface Store {
        @Insert(onConflict=OnConflictStrategy.REPLACE) void put(Piece row);
        @Insert(onConflict=OnConflictStrategy.REPLACE) void publish(Head head);
        @Query("SELECT * FROM Head WHERE id=1") Head head();
        @Query("SELECT body FROM Piece WHERE name=:name AND part=:part") String read(String name,int part);
        @Query("SELECT count(*) FROM Piece WHERE name=:name") int count(String name);
        @Query("SELECT DISTINCT name FROM Piece") List<String> names();
        @Query("DELETE FROM Piece WHERE name=:name") void drop(String name);
    }
    public abstract Store store();
    private static DiaryDb instance;
    static synchronized DiaryDb open(Context context) {
        if(instance==null) instance=Room.databaseBuilder(context.getApplicationContext(), DiaryDb.class,"diario.db").build();
        return instance;
    }
    // Publish only complete revisions. A crash during transfer leaves the previous diary readable.
    void commit(JSONObject msg) throws JSONException {
        Store store=store();
        beginTransaction();
        try {
            Head old=store.head();
            if((old==null?0:old.revision)!=msg.getLong("base")) throw new JSONException("conflict");
            Head head=new Head();
            head.revision=msg.getLong("revision");
            head.name=msg.getString("name");
            head.count=msg.getInt("count");
            if(head.revision<=msg.getLong("base") || head.count<1 || !head.name.startsWith("doc-"))
                throw new JSONException("revision");
            StringBuilder text=new StringBuilder();
            for(int i=0;i<head.count;i++){
                String part=store.read(head.name,i);
                if(part==null)throw new JSONException("missing");
                text.append(part);
            }
            JSONObject doc=new JSONObject(text.toString());
            JSONObject diary=doc.getJSONObject("diary");
            diary.getJSONArray("history");
            diary.getJSONObject("current");
            if(diary.optBoolean("testMode"))throw new JSONException("test");
            Set<String> keep=new HashSet<>();
            keep.add(head.name);
            JSONObject images=doc.getJSONObject("images");
            Iterator<String> keys=images.keys();
            while(keys.hasNext()){
                String key=keys.next();
                if(store.count(key)!=images.getInt(key))throw new JSONException("image");
                keep.add(key);
            }
            store.publish(head);
            for(String name:store.names())if(!keep.contains(name))store.drop(name);
            setTransactionSuccessful();
        } finally {endTransaction();}
    }
}
