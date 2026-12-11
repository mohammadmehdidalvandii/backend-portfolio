import mongoose from "mongoose";

// Strips the password hash from every serialized user (SR-2).
const removePassword = (_doc:unknown , ret:Record<string , unknown>)=>{
    Reflect.deleteProperty(ret, 'password');
    return ret;
};

const UserSchema = new mongoose.Schema({
    username:{
        type:String,
        required:[true , 'Username is required'],
        trim:true,
    },
    email:{
        type:String,
        required:[true , 'email is required'],
        unique:true,
    },
    password:{
        type:String,
        required:[true , 'password is required'],
        select:false,
    },
    role:{
        type:String,
        default:'USER'
    }
},{
    timestamps:true,
    toJSON:{
        transform:removePassword
    },
    toObject:{
        transform:removePassword
    }
});

const UserModel = mongoose.model('User', UserSchema);

export default UserModel
