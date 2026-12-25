import mongoose, { Schema } from "mongoose";

const userSchema=new Schema({
    id:{
        type:Number,
        required:true,
        unique: true
    },
    name:{
        type:String,
        required:true
    },
    email:{
        type:String,
        // Accounts created with a mobile number have no email
        required: function (this: { mobile?: string }) { return !this.mobile; }
    },
    mobile:{
        type:String,
        unique: true,
        sparse: true,
        // Customers always have a phone number. Admins and older chefs may sign in with email only
        required: function (this: { role?: string }) { return this.role === 'User' || this.role === 'Customer'; }
    },
     password:{
        type:String,
        required:true
    },
    role:{
        type:String,
        required:true,
        default:'User'
    },
    // Admin access such as "kitchens:edit". Missing means full access
    permissions:{
        type:[String],
        default:undefined
    },
    resetToken:{
        type:String,
    },
    resetTokenExpiry:{
        type:String
    }
})
const UserModel = mongoose.model("User", userSchema);
export { userSchema, UserModel };