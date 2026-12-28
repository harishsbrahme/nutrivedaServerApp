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
     emailVerified:{
        type:Boolean,
        default:false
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
// Admins, chefs and customers each have their own login table. Ids come from one count, so they never repeat between tables
const UserModel = mongoose.model("User", userSchema);
const ChefModel = mongoose.model("Chef", userSchema);
const CustomerModel = mongoose.model("Customer", userSchema);
export { userSchema, UserModel, ChefModel, CustomerModel };